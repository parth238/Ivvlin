"use client";

import { useRef, useState } from "react";

type Project = { id: string; label: string };

export function VoiceLabClient({ projects }: { projects: Project[] }) {
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [status, setStatus] = useState("Ready");
  const [lines, setLines] = useState<string[]>([]);
  const closeRef = useRef<(() => void) | null>(null);

  async function connect() {
    closeRef.current?.(); setLines([]); setStatus("Requesting microphone…");
    try {
      const secretRes = await fetch("/api/voice/realtime/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId }) });
      const secretBody = await secretRes.json() as { clientSecret?: string; message?: string };
      if (!secretRes.ok || !secretBody.clientSecret) throw new Error(secretBody.message || "Could not create a test session.");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const pc = new RTCPeerConnection();
      const audio = document.createElement("audio"); audio.autoplay = true;
      pc.ontrack = (event) => { audio.srcObject = event.streams[0]; };
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      const dc = pc.createDataChannel("oai-events");
      dc.onmessage = async (event) => {
        const e = JSON.parse(event.data) as { type?: string; transcript?: string; name?: string; call_id?: string };
        if (e.type === "response.output_audio_transcript.done" && e.transcript) setLines((old) => [...old, `Vaani: ${e.transcript}`]);
        if (e.type === "conversation.item.input_audio_transcription.completed" && e.transcript) setLines((old) => [...old, `You: ${e.transcript}`]);
        if (e.type === "response.function_call_arguments.done" && e.name && e.call_id) {
          const toolName = e.name;
          const callId = e.call_id;
          setLines((old) => [...old, `Vaani checked: ${toolName.replaceAll("_", " ")}`]);
          const toolRes = await fetch("/api/voice/realtime/tool", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId, toolName }) });
          const toolOutput = await toolRes.json().catch(() => ({ ok: false, error: "Tool response unavailable" }));
          dc.send(JSON.stringify({ type: "conversation.item.create", item: { type: "function_call_output", call_id: callId, output: JSON.stringify(toolOutput) } }));
          dc.send(JSON.stringify({ type: "response.create" }));
        }
      };
      const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
      const answer = await fetch("https://api.openai.com/v1/realtime/calls", { method: "POST", headers: { Authorization: `Bearer ${secretBody.clientSecret}`, "Content-Type": "application/sdp" }, body: offer.sdp });
      if (!answer.ok) throw new Error(`OpenAI connection failed (${answer.status}).`);
      await pc.setRemoteDescription({ type: "answer", sdp: await answer.text() });
      setStatus("Connected — speak naturally, interrupt Vaani, and ask anything.");
      closeRef.current = () => { dc.close(); pc.close(); stream.getTracks().forEach((t) => t.stop()); setStatus("Disconnected"); };
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not connect."); }
  }
  function disconnect() { closeRef.current?.(); closeRef.current = null; }
  return <section className="space-y-4 rounded-xl border border-[#1A1A1A] bg-[#0D0D0D] p-5 text-white">
    <div><h1 className="text-xl font-semibold">Vaani Voice Lab</h1><p className="mt-1 text-sm text-[#a3a3a3]">Private browser test. Your microphone connects directly to OpenAI Realtime; no phone number or Exotel is involved.</p></div>
    <div className="space-y-2">
      <p className="text-xs font-medium uppercase tracking-wide text-[#a3a3a3]">Test context</p>
      <div className="flex flex-wrap gap-2">
        <button onClick={() => setProjectId("")} className={`rounded-lg border px-3 py-2 text-sm ${!projectId ? "border-violet-400 bg-violet-500/20 text-white" : "border-[#444] text-[#d4d4d4]"}`}>General Vaani</button>
        {projects.map((p) => <button key={p.id} onClick={() => setProjectId(p.id)} className={`rounded-lg border px-3 py-2 text-sm ${projectId === p.id ? "border-violet-400 bg-violet-500/20 text-white" : "border-[#444] text-[#d4d4d4]"}`}>{p.label}</button>)}
      </div>
      {!projects.length && <p className="text-sm text-amber-300">No active projects were found for this workspace. You can still run a General Vaani test.</p>}
    </div>
    <div className="flex gap-2"><button onClick={connect} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium">Start test</button><button onClick={disconnect} className="rounded-lg border border-[#444] px-4 py-2 text-sm">End test</button></div>
    <p className="rounded-lg bg-[#111] p-3 text-sm text-[#d4d4d4]">{status}</p>
    {lines.length > 0 && <div className="max-h-72 space-y-2 overflow-auto rounded-lg border border-[#252525] p-3 text-sm">{lines.map((line, i) => <p key={i}>{line}</p>)}</div>}
  </section>;
}
