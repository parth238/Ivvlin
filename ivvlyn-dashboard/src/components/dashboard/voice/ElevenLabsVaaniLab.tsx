"use client";

import { Conversation } from "@elevenlabs/react";
import { useEffect, useRef, useState } from "react";

type Line = { speaker: "You" | "Vaani"; text: string };
type Lead = { id: string; name: string; project: string };
type Project = { id: string; name: string };
type ActiveConversation = { endSession: () => Promise<void>; setMicMuted: (muted: boolean) => void; getInputVolume: () => number };
type Status = "disconnected" | "connecting" | "connected" | "disconnecting";

function disconnectMessage(details: unknown) {
  if (!details || typeof details !== "object") return "Vaani disconnected before the session was ready.";
  const item = details as { message?: string; reason?: string; closeCode?: number; closeReason?: string };
  return item.message || item.closeReason || (item.closeCode ? `Connection closed (${item.closeCode}).` : item.reason ? `Conversation ended: ${item.reason}.` : "Vaani disconnected before the session was ready.");
}

export function ElevenLabsVaaniLab({ leads, projects }: { leads: Lead[]; projects: Project[] }) {
  const active = useRef<ActiveConversation | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [error, setError] = useState("");
  const [status, setStatus] = useState<Status>("disconnected");
  const [leadId, setLeadId] = useState("");
  const [demoProjectId, setDemoProjectId] = useState("");
  const [micMuted, setMicMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setMicLevel(active.current?.getInputVolume?.() ?? 0), 150);
    return () => { window.clearInterval(timer); void active.current?.endSession(); };
  }, []);

  async function requestMicrophone() {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser does not provide microphone access. Open the lab in Chrome, Edge, or Safari on localhost/HTTPS.");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      stream.getTracks().forEach((track) => track.stop());
    } catch (error) {
      const name = error instanceof DOMException ? error.name : "";
      if (name === "NotAllowedError" || name === "SecurityError") throw new Error("Microphone permission is blocked. Use the lock icon in your browser address bar, allow Microphone for localhost, then reload this page.");
      if (name === "NotFoundError") throw new Error("No microphone was found. Connect/select an input microphone in your system settings, then retry.");
      throw new Error("Could not access the microphone. Check browser permissions and the selected input device.");
    }
  }

  async function start() {
    setError("");
    setLines([]);
    setStatus("connecting");
    try {
      if (!leadId && !demoProjectId) throw new Error("Choose a live lead or a demo project before starting Vaani.");
      await requestMicrophone();
      const res = await fetch("/api/voice/elevenlabs/token", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(leadId ? { leadId } : { demoProjectId }) });
      const body = await res.json() as { signedUrl?: string; dynamicVariables?: Record<string, string | number | boolean>; message?: string };
      if (!res.ok || !body.signedUrl) throw new Error(body.message || "Could not start the test.");
      active.current = await Conversation.startSession({
        signedUrl: body.signedUrl,
        dynamicVariables: body.dynamicVariables,
        connectionType: "websocket",
        onStatusChange: ({ status: nextStatus }) => setStatus(nextStatus),
        onMessage: (message) => {
          if (!message.message) return;
          setLines((old) => [...old, { speaker: message.role === "user" ? "You" : "Vaani", text: message.message }]);
        },
        onDisconnect: (details) => {
          active.current = null;
          setStatus("disconnected");
          if (details.reason !== "user") setError(disconnectMessage(details));
        },
        onError: (message) => setError(message || "ElevenLabs could not start Vaani."),
      });
    } catch (e) {
      active.current = null;
      setMicMuted(false);
      setStatus("disconnected");
      setError(e instanceof Error ? e.message : "Could not start the test.");
    }
  }

  async function end() {
    setStatus("disconnecting");
    await active.current?.endSession();
    active.current = null;
    setMicMuted(false);
    setStatus("disconnected");
  }

  const connected = status === "connected";
  return <section className="space-y-4 rounded-xl border border-[#1A1A1A] bg-[#0D0D0D] p-5 text-white">
    <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-violet-300">ElevenLabs Agent</p><h1 className="mt-1 text-xl font-semibold">Vaani — Site Booking Lab</h1><p className="mt-1 text-sm text-[#a3a3a3]">Each test injects one lead and its locked Supabase project as hidden dynamic context.</p></div>
    <div className="flex items-center gap-3"><span className={`h-2.5 w-2.5 rounded-full ${connected ? "bg-emerald-400" : status === "connecting" ? "bg-amber-400" : "bg-zinc-500"}`} /><span className="text-sm capitalize">{status}</span></div>
    <label className="block text-sm"><span className="mb-1.5 block text-[#c4c4c4]">Live lead test</span><select value={leadId} onChange={(event) => { setLeadId(event.target.value); setDemoProjectId(""); }} disabled={status !== "disconnected"} className="w-full rounded-lg border border-[#444] bg-[#111] px-3 py-2 text-white"><option value="">Select a lead with a locked project</option>{leads.map((lead) => <option key={lead.id} value={lead.id}>{lead.name} — {lead.project}</option>)}</select></label>
    <label className="block text-sm"><span className="mb-1.5 block text-[#c4c4c4]">Localhost demo — no lead changes</span><select value={demoProjectId} onChange={(event) => { setDemoProjectId(event.target.value); setLeadId(""); }} disabled={status !== "disconnected"} className="w-full rounded-lg border border-[#444] bg-[#111] px-3 py-2 text-white"><option value="">Choose any project to test its isolated context</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
    <div className="flex flex-wrap items-center gap-2"><button onClick={start} disabled={status !== "disconnected"} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium disabled:opacity-50">Start Vaani</button><button onClick={() => void end()} disabled={!connected} className="rounded-lg border border-[#444] px-4 py-2 text-sm disabled:opacity-50">End test</button><button onClick={() => { const next = !micMuted; active.current?.setMicMuted(next); setMicMuted(next); }} disabled={!connected} className="rounded-lg border border-[#444] px-4 py-2 text-sm disabled:opacity-50">{micMuted ? "Unmute mic" : "Mute mic"}</button>{connected && <span className="text-xs text-[#a3a3a3]">Mic {micMuted ? "muted" : micLevel > 0.02 ? "hearing you" : "on — speak normally"}</span>}</div>
    {error && <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
    <div className="rounded-lg border border-[#252525] bg-[#111] p-4"><p className="text-sm font-medium">Isolation check</p><p className="mt-1 text-xs text-[#a3a3a3]">The localhost demo creates no lead or booking. It gives Vaani only the selected project card. Ask about another project during the test; she must not answer or switch projects.</p></div>
    <div className="min-h-48 max-h-96 space-y-3 overflow-auto rounded-lg border border-[#252525] bg-[#111] p-4 text-sm">{lines.length ? lines.map((line, i) => <p key={i}><span className={line.speaker === "You" ? "text-violet-300" : "text-emerald-300"}>{line.speaker}:</span> {line.text}</p>) : <p className="text-[#737373]">Start a test, allow microphone access, and ask Vaani about a live Sarthak project.</p>}</div>
  </section>;
}
