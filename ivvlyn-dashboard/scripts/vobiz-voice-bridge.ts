import { createHmac, timingSafeEqual } from "crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "http";
import { createClient } from "@supabase/supabase-js";
import OpenAI from "openai";
import WebSocket, { WebSocketServer } from "ws";

type CallSession = { clientId: string; projectId: string; leadId: string; exp: number };
type Project = { id: string; name: string | null; display_name: string | null; location_text: string | null; description: string | null; configurations: string | null; possession_date: string | null; price_range_display: string | null; brochure_url: string | null; map_link: string | null; video_url: string | null; salesperson_name: string | null; rera_number?: string | null; voice_context?: string | null };
type Lead = { lead_id: string; name: string | null; phone: string | null; primary_project_id: string | null; budget: string | null; bhk_preference: string | null; loan_required: string | null; purchase_timeline: string | null; ai_summary: string | null };

const port = Number(process.env.VOBIZ_VOICE_PORT || 3100);
const publicUrl = process.env.VOBIZ_VOICE_PUBLIC_URL?.replace(/\/$/, "");
const secret = process.env.VOICE_WORKER_SESSION_SECRET?.trim();
const deepgramKey = process.env.DEEPGRAM_API_KEY?.trim();
const groqKey = process.env.GROQ_API_KEY?.trim();
const rumikKey = process.env.RUMIK_API_KEY?.trim();
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || "").trim();
const vobizAuthId = process.env.VOBIZ_AUTH_ID?.trim();
const vobizAuthToken = process.env.VOBIZ_AUTH_TOKEN?.trim();
const vobizNumber = process.env.VOBIZ_NUMBER?.trim();
if (!publicUrl || !secret || !deepgramKey || !groqKey || !rumikKey || !supabaseUrl || !serviceKey || !vobizAuthId || !vobizAuthToken || !vobizNumber) throw new Error("Vobiz bridge requires public URL, session secret, provider keys, Supabase service-role credentials, and Vobiz credentials.");

function verify(token: string | null): CallSession | null {
  if (!token) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = createHmac("sha256", secret!).update(payload).digest("base64url");
  if (signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  try {
    const value = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as CallSession;
    return value.clientId && value.projectId && value.leadId && value.exp > Date.now() / 1000 ? value : null;
  } catch { return null; }
}

const xml = (value: string) => value.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);
const card = (project: Project) => [["Project", project.display_name || project.name], ["Location", project.location_text], ["Overview", project.description], ["Configurations", project.configurations], ["Possession", project.possession_date], ["Pricing status", project.price_range_display], ["Brochure", project.brochure_url], ["Map", project.map_link], ["Video", project.video_url], ["RERA", project.rera_number], ["Advisor", project.salesperson_name], ["Approved facts", project.voice_context]].filter(([, value]) => Boolean(value?.trim())).map(([label, value]) => `- ${label}: ${value}`).join("\n");
const prompt = (business: string, agent: string | null, project: Project, lead: Lead) => `You are ${agent || "Vaani"}, ${business}'s cheerful, confident, and professional female virtual sales consultant on a live phone call. Never say "Arii Jii", "Arre ji", "Arre", "Arey", "Yaar". Keep it professional and warm. Speak concise natural Hindi/Hinglish, 1-2 sentences per turn. This call is permanently locked to ONLY ${project.display_name || project.name}. If the caller says hello/interrupts opening, immediately greet: "Namaste ${lead.name ? `${lead.name} ji` : "ji"}, main Vaani bol rahi hoon ${business} se. Aapne ${project.display_name || project.name} ke liye enquiry ki thi — kya main aapse do minute baat kar sakti hoon?" If asked about RERA approval (e.g. "RERA aa gya ky?"): answer immediately and clearly that ${project.display_name || project.name} is fully RERA approved and state the RERA registration number from the project card. If facts are missing, say the advisor will confirm. If caller says stop, wrong number, or not interested, acknowledge once and end politely.\n\nPROJECT CARD\n${card(project)}\n\nKNOWN LEAD CONTEXT, do not ask again unless corrected\nName: ${lead.name || "unknown"}\nBudget: ${lead.budget || "unknown"}\nBHK: ${lead.bhk_preference || "unknown"}\nLoan: ${lead.loan_required || "unknown"}\nTimeline: ${lead.purchase_timeline || "unknown"}\nPrevious summary: ${lead.ai_summary || "none"}`;

function pcm24kToMulaw8k(input: Buffer) {
  const samples = Math.floor(input.length / 2); const output = Buffer.alloc(Math.floor(samples / 3));
  for (let i = 0, out = 0; i + 2 < samples; i += 3, out++) output[out] = linearToMulaw(input.readInt16LE(i * 2));
  return output;
}
function linearToMulaw(sample: number) {
  const sign = sample < 0 ? 0x80 : 0; const magnitude = Math.min(Math.abs(sample), 32635) + 132; let exponent = 7;
  for (let mask = 0x4000; exponent > 0 && !(magnitude & mask); mask >>= 1) exponent--;
  return ~(sign | (exponent << 4) | ((magnitude >> (exponent + 3)) & 0x0f)) & 0xff;
}

async function loadContext(session: CallSession) {
  const db = createClient(supabaseUrl!, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const [{ data: client }, { data: project }, { data: lead }] = await Promise.all([
    db.from("clients").select("business_name,agent_name").eq("id", session.clientId).maybeSingle(),
    db.from("projects").select("id,name,display_name,location_text,description,configurations,possession_date,price_range_display,brochure_url,map_link,video_url,salesperson_name,rera_number,voice_context").eq("id", session.projectId).eq("client_id", session.clientId).eq("is_active", true).maybeSingle(),
    db.from("leads").select("lead_id,name,phone,primary_project_id,budget,bhk_preference,loan_required,purchase_timeline,ai_summary").eq("lead_id", session.leadId).eq("client_id", session.clientId).maybeSingle(),
  ]);
  if (!client || !project || !lead || (lead.primary_project_id && lead.primary_project_id !== session.projectId)) throw new Error("Call context is unavailable or violates the locked-project boundary.");
  return { db, client: client as { business_name: string; agent_name: string | null }, project: project as Project, lead: lead as Lead };
}

const http = createServer(async (req: IncomingMessage, res: ServerResponse) => {
  const url = new URL(req.url || "/", publicUrl);
  if (req.method === "POST" && url.pathname === "/vobiz/answer") {
    const token = url.searchParams.get("session");
    if (!verify(token)) { res.writeHead(403, { "content-type": "application/xml" }); return res.end("<?xml version=\"1.0\"?><Response><Hangup/></Response>"); }
    const stream = `${publicUrl}/vobiz/stream?session=${encodeURIComponent(token!)}`.replace(/^https:/, "wss:");
    const status = `${publicUrl}/vobiz/status?session=${encodeURIComponent(token!)}`;
    const body = `<?xml version="1.0" encoding="UTF-8"?><Response><Connect><Stream bidirectional="true" keepCallAlive="true" contentType="audio/x-mulaw;rate=8000" statusCallbackUrl="${xml(status)}">${xml(stream)}</Stream></Connect></Response>`;
    res.writeHead(200, { "content-type": "application/xml" }); return res.end(body);
  }
  if (req.method === "POST" && url.pathname === "/vobiz/dial") {
    const token = url.searchParams.get("session"); const session = verify(token);
    if (!session) { res.writeHead(403, { "content-type": "application/json" }); return res.end(JSON.stringify({ message: "Invalid call session." })); }
    try {
      const context = await loadContext(session); const destination = context.lead.phone?.replace(/\s/g, "");
      if (!destination) throw new Error("The selected lead has no phone number.");
      const answerUrl = `${publicUrl}/vobiz/answer?session=${encodeURIComponent(token!)}`;
      const hangupUrl = `${publicUrl}/vobiz/status?session=${encodeURIComponent(token!)}`;
      const upstream = await fetch(`https://api.vobiz.ai/api/v1/Account/${encodeURIComponent(vobizAuthId!)}/Call/`, { method: "POST", headers: { "content-type": "application/json", "X-Auth-ID": vobizAuthId!, "X-Auth-Token": vobizAuthToken! }, body: JSON.stringify({ from: vobizNumber, to: destination, answer_url: answerUrl, answer_method: "POST", hangup_url: hangupUrl, hangup_method: "POST" }) });
      const body = await upstream.json().catch(() => ({})) as { request_uuid?: string; call_uuid?: string; message?: string };
      if (!upstream.ok) throw new Error(body.message || `Vobiz rejected the call (${upstream.status}).`);
      await context.db.from("voice_calls").insert({ client_id: session.clientId, lead_id: session.leadId, project_id: session.projectId, provider_call_id: body.call_uuid || body.request_uuid || null, status: "started", metadata: { provider: "vobiz", runtime: "ivvlyn-vobiz-bridge" } });
      res.writeHead(202, { "content-type": "application/json" }); return res.end(JSON.stringify({ ok: true, providerCallId: body.call_uuid || body.request_uuid || null }));
    } catch (error) { res.writeHead(422, { "content-type": "application/json" }); return res.end(JSON.stringify({ message: error instanceof Error ? error.message : "Could not initiate call." })); }
  }
  if (req.method === "POST" && url.pathname === "/vobiz/status") { res.writeHead(204); return res.end(); }
  res.writeHead(404); res.end();
});
const ws = new WebSocketServer({ noServer: true });
http.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url || "/", publicUrl);
  if (url.pathname !== "/vobiz/stream" || !verify(url.searchParams.get("session"))) return socket.destroy();
  ws.handleUpgrade(req, socket, head, (client) => ws.emit("connection", client, req));
});

ws.on("connection", async (carrier, request) => {
  const session = verify(new URL(request.url || "/", publicUrl).searchParams.get("session")); if (!session) return carrier.close(1008, "invalid session");
  let context: Awaited<ReturnType<typeof loadContext>>;
  try { context = await loadContext(session); } catch { return carrier.close(1008, "invalid context"); }
  const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [{ role: "system", content: prompt(context.client.business_name, context.client.agent_name, context.project, context.lead) }];
  const groq = new OpenAI({ apiKey: groqKey, baseURL: "https://api.groq.com/openai/v1" });
  const deepgram = new WebSocket("wss://api.deepgram.com/v1/listen?encoding=mulaw&sample_rate=8000&model=nova-3&language=multi&interim_results=true&endpointing=250&utterance_end_ms=700&vad_events=true", { headers: { Authorization: `Token ${deepgramKey}` } });
  let callId = ""; let streamId = ""; let responding = false; let cancelled = false; let rumik: WebSocket | null = null; let transcript = "";
  const interrupt = () => { cancelled = true; if (rumik && rumik.readyState === WebSocket.OPEN) rumik.send(JSON.stringify({ type: "cancel" })); if (carrier.readyState === WebSocket.OPEN) carrier.send(JSON.stringify({ event: "clearAudio", streamId })); };
  async function speak(text: string) {
    const mint = await fetch("https://silk-api.rumik.ai/v1/tts/ws-connect", { method: "POST", headers: { Authorization: `Bearer ${rumikKey}`, "content-type": "application/json" }, body: JSON.stringify({ model: "mulberry", text }) });
    const data = await mint.json() as { ws_url?: string; token?: string }; if (!mint.ok || !data.ws_url || !data.token) throw new Error("Rumik stream could not be created");
    rumik = new WebSocket(`${data.ws_url}${data.ws_url.includes("?") ? "&" : "?"}token=${encodeURIComponent(data.token)}`);
    await new Promise<void>((resolve, reject) => {
      rumik!.on("open", () => rumik!.send(JSON.stringify({ text, description: "warm concise Indian female real-estate consultant, natural Hindi and Hinglish" })));
      rumik!.on("message", (raw, binary) => { if (cancelled || !binary || carrier.readyState !== WebSocket.OPEN) return; const audio = pcm24kToMulaw8k(Buffer.from(raw as Buffer)); if (audio.length) carrier.send(JSON.stringify({ event: "playAudio", media: { contentType: "audio/x-mulaw", sampleRate: 8000, payload: audio.toString("base64") } })); });
      rumik!.once("error", reject); rumik!.on("close", () => resolve()); rumik!.on("message", (raw, binary) => { if (!binary && (() => { try { return JSON.parse(raw.toString()).type === "done"; } catch { return false; } })()) rumik!.close(); });
    });
  }
  async function respond(text: string) {
    if (responding || !text.trim()) return;
    responding = true; cancelled = false; messages.push({ role: "user", content: text }); transcript += `Caller: ${text}\n`;
    let reply = "";
    let pending = "";
    const say = async (sentence: string) => {
      const normalized = sentence.replace(/\s+/g, " ").trim();
      if (!normalized || cancelled) return;
      reply += `${reply ? " " : ""}${normalized}`;
      transcript += `Vaani: ${normalized}\n`;
      await speak(normalized);
    };
    try {
      // Start Rumik as soon as a complete sentence arrives instead of waiting for
      // the entire model response. This materially improves time-to-first-audio.
      const stream = await groq.chat.completions.create({ model: "llama-3.3-70b-versatile", temperature: 0.4, max_tokens: 140, messages, stream: true });
      for await (const chunk of stream) {
        if (cancelled) break;
        pending += chunk.choices[0]?.delta?.content || "";
        const sentence = pending.match(/^([\s\S]*?[.!?।])(?=\s|$)/)?.[1];
        if (sentence) { pending = pending.slice(sentence.length); await say(sentence); }
      }
      await say(pending || (reply ? "" : "Main aapke advisor se callback arrange karwa deti hoon."));
      if (reply && !cancelled) messages.push({ role: "assistant", content: reply });
    } finally { responding = false; rumik = null; }
  }
  deepgram.on("message", (raw) => { const event = JSON.parse(raw.toString()) as { type?: string; speech_final?: boolean; channel?: { alternatives?: Array<{ transcript?: string }> } }; if (event.type === "SpeechStarted") interrupt(); const text = event.channel?.alternatives?.[0]?.transcript?.trim() || ""; if (text && event.speech_final) void respond(text); });
  carrier.on("message", (raw) => { try { const event = JSON.parse(raw.toString()) as { event?: string; callId?: string; streamId?: string; media?: { payload?: string } }; if (event.event === "start") { callId = event.callId || ""; streamId = event.streamId || ""; } if (event.event === "media" && event.media?.payload && deepgram.readyState === WebSocket.OPEN) deepgram.send(Buffer.from(event.media.payload, "base64")); if (event.event === "stop") carrier.close(); } catch { /* ignore malformed carrier frames */ } });
  carrier.on("close", async () => {
    deepgram.close(); interrupt();
    const update = { status: "completed", transcript, ended_at: new Date().toISOString(), metadata: { provider: "vobiz", runtime: "ivvlyn-vobiz-bridge" } };
    // The outbound request creates the audit row. Update that row when Vobiz
    // supplies a matching call ID; only create a fallback for an unexpected
    // incoming stream that has no corresponding outbound request.
    if (callId) {
      const { data } = await context.db.from("voice_calls").update(update).eq("client_id", session.clientId).eq("provider_call_id", callId).select("id").maybeSingle();
      if (data) return;
    }
    await context.db.from("voice_calls").insert({ client_id: session.clientId, lead_id: session.leadId, project_id: session.projectId, provider_call_id: callId || null, ...update });
  });
});
http.listen(port, () => console.log(`Vobiz voice bridge listening on :${port}`));
