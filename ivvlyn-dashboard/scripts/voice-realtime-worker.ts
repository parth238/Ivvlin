import { createHmac, timingSafeEqual } from "crypto";
import { createClient } from "@supabase/supabase-js";
import OpenAI from "openai";
import WebSocket, { WebSocketServer } from "ws";

type Session = { clientId: string; projectId: string; leadId?: string | null; exp: number };
type Project = { name: string | null; display_name: string | null; location_text: string | null; description: string | null; configurations: string | null; possession_date: string | null; price_range_display: string | null; brochure_url: string | null; map_link: string | null; video_url: string | null; salesperson_name: string | null; rera_number?: string | null; voice_context?: string | null };
const port = Number(process.env.VOICE_WORKER_PORT || 3001);
const secret = process.env.VOICE_WORKER_SESSION_SECRET?.trim();
const deepgramKey = process.env.DEEPGRAM_API_KEY?.trim();
const groqKey = process.env.GROQ_API_KEY?.trim();
const rumikKey = process.env.RUMIK_API_KEY?.trim();
const rumikModel = process.env.RUMIK_TTS_MODEL?.trim() || "mulberry";
const rumikMugaTone = process.env.RUMIK_MUGA_TONE?.trim() || "neutral";
const rumikMulberrySpeaker = process.env.RUMIK_MULBERRY_SPEAKER?.trim();
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || "").trim();
if (!secret || !deepgramKey || !groqKey || !rumikKey || !supabaseUrl || !serviceKey) throw new Error("Voice worker requires VOICE_WORKER_SESSION_SECRET, Deepgram, Groq, Rumik and Supabase service-role environment variables.");

function verify(token: string | null): Session | null {
  if (!token) return null; const [payload, signature] = token.split("."); if (!payload || !signature) return null;
  const expected = createHmac("sha256", secret!).update(payload).digest("base64url");
  if (signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  try { const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Session; return data.exp > Date.now() / 1000 ? data : null; } catch { return null; }
}
const card = (p: Project) => [["Project", p.display_name || p.name], ["Location", p.location_text], ["Overview", p.description], ["Configurations", p.configurations], ["Possession", p.possession_date], ["Pricing status", p.price_range_display], ["Brochure", p.brochure_url], ["Map", p.map_link], ["Video", p.video_url], ["RERA", p.rera_number], ["Advisor", p.salesperson_name], ["Approved facts", p.voice_context]].filter(([, v]) => Boolean(v?.trim())).map(([k, v]) => `- ${k}: ${v}`).join("\n");
function prompt(business: string, name: string, facts: string, lead?: { name?: string | null; bhk_preference?: string | null; budget?: string | null; loan_required?: string | null; purchase_timeline?: string | null; ai_summary?: string | null } | null) { return `You are Vaani, ${business} ki sales consultant. Speak cheerful, confident, highly professional Hindi/Hinglish using feminine Hindi. Never say "Arii Jii", "Arre ji", "Arre", "Arey", "Yaar". Keep it professional and warm. This call is locked to ONLY ${name}. Approved project facts:\n${facts}\nKnown lead context: name=${lead?.name || "unknown"}; BHK/size=${lead?.bhk_preference || "unknown"}; budget=${lead?.budget || "unknown"}; loan=${lead?.loan_required || "unknown"}; timeline=${lead?.purchase_timeline || "unknown"}; summary=${lead?.ai_summary || "none"}.\nIf caller says hello/interrupts opening: [brightly] Namaste ${lead?.name ? `${lead.name} ji` : "ji"}, main Vaani bol rahi hoon ${business} se. Aapne ${name} ke liye enquiry ki thi — kya main aapse do minute baat kar sakti hoon? If caller asks about RERA approval (e.g. "RERA aa gya ky?"): answer immediately and clearly that ${name} is fully RERA approved and give the RERA number from the approved facts. If busy/no, ask their convenient callback time. If yes, ask if looking for residential use or investment. For plotted projects ask plot/size—not BHK. After preference, ask budget, then naturally offer a site visit.\nKeep each turn 1–2 spoken sentences.`; }

function speechText(value: string) {
  let text = value.replace(/^\s*\[(brightly|warmly|curious|reassuringly|gently|lightly|happily)\]\s*/i, "")
    .replace(/\bplots\b/gi, "प्लॉट्स").replace(/\bplot\b/gi, "प्लॉट")
    .replace(/\bproperties\b/gi, "प्रॉपर्टीज").replace(/\bproperty\b/gi, "प्रॉपर्टी")
    .replace(/\bflats\b/gi, "फ्लैट्स").replace(/\bflat\b/gi, "फ्लैट")
    .replace(/\bcommercial\b/gi, "कमर्शियल").replace(/\bresidential\b/gi, "रेज़िडेंशियल")
    .replace(/\bfloors\b/gi, "फ्लोर्स").replace(/\bfloor\b/gi, "फ्लोर")
    .replace(/\bdhanyava?d\b/gi, "धन्यवाद")
    .replace(/\bBHK\b/g, "बी एच के").replace(/\bRERA\b/g, "रेरा")
    .replace(/\bsq\.?\s*ft\.?\b/gi, "square feet").replace(/\b(?:2|two)\s+minutes?\b/gi, "दो मिनट").replace(/₹\s*/g, "रुपये ");
  // Add stable client/project pronunciations without changing prompts or code:
  // RUMIK_PRONUNCIATION_OVERRIDES='{"Project X":"प्रोजेक्ट एक्स"}'
  try {
    const overrides = JSON.parse(process.env.RUMIK_PRONUNCIATION_OVERRIDES || "{}") as Record<string, string>;
    for (const [from, to] of Object.entries(overrides)) if (from && to) text = text.replace(new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), to);
  } catch { /* Ignore a malformed optional pronunciation dictionary. */ }
  return text;
}
function expressionOf(value: string) { return value.match(/^\s*\[(brightly|warmly|curious|reassuringly|gently|lightly|happily)\]/i)?.[1]?.toLowerCase() || "warmly"; }
function mulberryDescription(expression: string) { return `the same consistent Vaani identity on every turn: confident, friendly Indian woman in her late twenties; native Hindi and Hinglish pronunciation; relaxed conversational pacing like a trusted helpful friend; crisp real-estate words including flat, commercial, residential, floor, plot, property and square feet; ${expression} delivery, warm and positive but never giggly, overly excited, or scripted`; }

async function streamRumik(text: string, browser: WebSocket) {
  const expression = expressionOf(text); const speakable = speechText(text);
  const mint = await fetch("https://silk-api.rumik.ai/v1/tts/ws-connect", { method: "POST", headers: { Authorization: `Bearer ${rumikKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ model: rumikModel, text: speakable }) });
  const session = await mint.json() as { ws_url?: string; token?: string; error?: string };
  if (!mint.ok || !session.ws_url || !session.token) throw new Error(session.error || "Could not create Rumik stream");
  const voice = new WebSocket(`${session.ws_url}?token=${encodeURIComponent(session.token)}`);
  voice.binaryType = "arraybuffer";
  const close = () => { if (voice.readyState === WebSocket.OPEN || voice.readyState === WebSocket.CONNECTING) voice.close(); };
  (browser as WebSocket & { cancelVoice?: () => void }).cancelVoice = close;
  await new Promise<void>((resolve, reject) => {
    voice.on("open", () => voice.send(rumikModel === "muga"
      ? JSON.stringify({ text: `[${rumikMugaTone}] ${speakable}` })
      : JSON.stringify({ text: speakable, ...(rumikMulberrySpeaker ? { speaker: rumikMulberrySpeaker, f0_up_key: 0 } : {}), description: mulberryDescription(expression) })));
    voice.on("message", (data, isBinary) => { if (isBinary && browser.readyState === WebSocket.OPEN) browser.send(data, { binary: true }); else if (!isBinary && JSON.parse(data.toString()).type === "done") resolve(); });
    voice.on("error", reject); voice.on("close", () => resolve());
  });
  if ((browser as WebSocket & { cancelVoice?: () => void }).cancelVoice === close) delete (browser as WebSocket & { cancelVoice?: () => void }).cancelVoice;
}

const server = new WebSocketServer({ port, path: "/voice" });
server.on("connection", async (browser, request) => {
  const session = verify(new URL(request.url || "", "http://localhost").searchParams.get("token"));
  if (!session) { browser.close(1008, "Invalid or expired session"); return; }
  const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const [{ data: client }, { data: project }, { data: lead }] = await Promise.all([
    db.from("clients").select("business_name,agent_name").eq("id", session.clientId).maybeSingle(),
    db.from("projects").select("name,display_name,location_text,description,configurations,possession_date,price_range_display,brochure_url,map_link,video_url,salesperson_name").eq("id", session.projectId).eq("client_id", session.clientId).eq("is_active", true).maybeSingle(),
    session.leadId ? db.from("leads").select("lead_id,name,primary_project_id,budget,bhk_preference,loan_required,purchase_timeline,ai_summary").eq("client_id", session.clientId).eq("lead_id", session.leadId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (!client || !project) { browser.close(1008, "Project unavailable"); return; }
  if (session.leadId && (!lead || (lead.primary_project_id && lead.primary_project_id !== session.projectId))) { browser.close(1008, "Lead is not authorized for this project"); return; }
  const p = project as Project; const c = client as { business_name: string; agent_name: string | null };
  const groq = new OpenAI({ apiKey: groqKey, baseURL: "https://api.groq.com/openai/v1" });
  const knownLead = lead as { name?: string | null; budget?: string | null; bhk_preference?: string | null; loan_required?: string | null; purchase_timeline?: string | null; ai_summary?: string | null } | null;
  const leadContext = knownLead ? `\nKnown lead context, never ask again unless corrected: name=${knownLead.name || "unknown"}; budget=${knownLead.budget || "unknown"}; BHK=${knownLead.bhk_preference || "unknown"}; loan=${knownLead.loan_required || "unknown"}; timeline=${knownLead.purchase_timeline || "unknown"}; prior summary=${knownLead.ai_summary || "none"}.` : "";
  const professionalFlow = ` Use professional Hinglish only. Do not use casual fillers such as "dekho na", "arre", "ekdum", "badhiya", or "batao na". After the caller agrees to two minutes, immediately ask: "Aap is property mein residential purpose ke liye interested hain ya investment ke liye?" For plotted projects ask this before asking plot size. Ask one question at a time. Never repeat a complete answer unless requested; if unclear, ask the caller to repeat briefly.`;
  const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [{ role: "system", content: prompt(c.business_name, p.display_name || p.name || "this project", card(p), knownLead) + professionalFlow + leadContext }];
  const deepgram = new WebSocket("wss://api.deepgram.com/v1/listen?model=nova-3&language=multi&smart_format=true&interim_results=true&encoding=linear16&sample_rate=16000&channels=1&endpointing=700&utterance_end_ms=1000&keyterm=Vaani", { headers: { Authorization: `Token ${deepgramKey}` } });
  let responding = false;
  let lastFinalTranscript = "";
  let finalTimer: ReturnType<typeof setTimeout> | null = null;
  let activeTurn = 0;
  let completionAbort: AbortController | null = null;
  let greeted = false;
  async function respond(transcript: string) {
    if (responding || !transcript.trim()) return;
    responding = true; const turn = ++activeTurn; completionAbort = new AbortController();
    browser.send(JSON.stringify({ type: "transcript", text: transcript, final: true })); messages.push({ role: "user", content: transcript });
    try {
      // Start TTS at each completed sentence rather than waiting for the whole
      // model answer. This reduces the perceived response delay substantially.
      const completion = await groq.chat.completions.create({ model: "llama-3.3-70b-versatile", temperature: 0.55, max_tokens: 180, messages, stream: true }, { signal: completionAbort.signal });
      let reply = ""; let pending = "";
      const say = async (sentence: string) => {
        const text = sentence.replace(/\s+/g, " ").trim(); if (!text || turn !== activeTurn) return;
        reply += `${reply ? " " : ""}${text}`; browser.send(JSON.stringify({ type: "assistant", text })); await streamRumik(text, browser);
      };
      for await (const chunk of completion) {
        if (turn !== activeTurn) break;
        pending += chunk.choices[0]?.delta?.content || "";
        const sentence = pending.match(/^([\s\S]*?[.!?।])(?=\s|$)/)?.[1];
        if (sentence) { pending = pending.slice(sentence.length); await say(sentence); }
      }
      if (turn === activeTurn) await say(pending || (reply ? "" : "Maaf kijiye, ek baar phir boliye."));
      if (reply && turn === activeTurn) messages.push({ role: "assistant", content: reply });
      if (turn === activeTurn) browser.send(JSON.stringify({ type: "audio_done" }));
    } catch (error) { if (turn === activeTurn && !(error instanceof Error && error.name === "AbortError")) browser.send(JSON.stringify({ type: "error", message: error instanceof Error ? error.message : "Voice response failed" })); }
    finally { if (turn === activeTurn) { responding = false; completionAbort = null; } }
  }
  const appendFinal = (text: string) => {
    if (!lastFinalTranscript) { lastFinalTranscript = text; return; }
    if (lastFinalTranscript.endsWith(text)) return;
    if (text.includes(lastFinalTranscript)) { lastFinalTranscript = text; return; }
    lastFinalTranscript = `${lastFinalTranscript} ${text}`;
  };
  const completeTurn = () => {
    if (finalTimer) { clearTimeout(finalTimer); finalTimer = null; }
    const completed = lastFinalTranscript.trim(); lastFinalTranscript = "";
    if (completed) void respond(completed);
  };
  deepgram.on("message", (raw) => {
    const event = JSON.parse(raw.toString()) as { type?: string; is_final?: boolean; speech_final?: boolean; channel?: { alternatives?: Array<{ transcript?: string }> } };
    const text = event.channel?.alternatives?.[0]?.transcript?.trim() || "";
    if (text && !event.is_final) { browser.send(JSON.stringify({ type: "transcript", text, final: false })); if (finalTimer) { clearTimeout(finalTimer); finalTimer = null; } }
    if (text && event.is_final) {
      appendFinal(text);
      // A safety net for browsers/streams where Deepgram sends final segments
      // but omits a later UtteranceEnd event. New speech always resets it.
      if (finalTimer) clearTimeout(finalTimer);
      finalTimer = setTimeout(completeTurn, 1400);
    }
    // UtteranceEnd has no transcript payload. Retain the preceding final result
    // and use it when Deepgram signals the silence boundary.
    if (event.speech_final || event.type === "UtteranceEnd") completeTurn();
  });
  deepgram.on("open", () => {
    if (greeted) return; greeted = true;
    const greeting = `[warmly] Namaste${knownLead?.name ? ` ${knownLead.name} ji` : " ji"}, main Vaani bol rahi hoon ${c.business_name} se. Kya main aapse abhi 2 minute baat kar sakti hoon?`;
    messages.push({ role: "assistant", content: greeting });
    browser.send(JSON.stringify({ type: "assistant", text: greeting }));
    void streamRumik(greeting, browser).then(() => browser.send(JSON.stringify({ type: "audio_done" }))).catch((error) => browser.send(JSON.stringify({ type: "error", message: error instanceof Error ? error.message : "Opening greeting failed" })));
  });
  // Never expose credentials, but return the provider's safe transport reason so
  // local testing can distinguish a rejected stream from a browser-audio issue.
  deepgram.on("error", (error) => browser.send(JSON.stringify({ type: "error", message: `Deepgram stream failed: ${error.message}` })));
  browser.on("message", (audio, isBinary) => {
    if (isBinary && deepgram.readyState === WebSocket.OPEN && !responding) deepgram.send(audio);
    else if (!isBinary) {
      try {
        const control = JSON.parse(audio.toString()).type;
        if (control === "barge_in") {
          activeTurn++; completionAbort?.abort(); completionAbort = null; responding = false;
          (browser as WebSocket & { cancelVoice?: () => void }).cancelVoice?.();
          browser.send(JSON.stringify({ type: "interrupted" }));
        }
        if (control === "end_of_utterance" && deepgram.readyState === WebSocket.OPEN && !responding) deepgram.send(JSON.stringify({ type: "Finalize" }));
      } catch {}
    }
  });
  browser.on("close", () => { if (finalTimer) clearTimeout(finalTimer); deepgram.close(); });
});
console.log(`Vaani realtime voice worker listening on ws://localhost:${port}/voice`);
