"use client";

import {
  Room,
  RoomEvent,
  Track,
  type Participant,
  type RemoteTrack,
  type TranscriptionSegment,
} from "livekit-client";
import { Mic, PhoneCall, ShieldCheck, TestTube2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { extractLocalTranscriptDetails } from "@/lib/voice/local-transcript-capture";

type Project = { id: string; name: string };
type Line = { speaker: "You" | "Caller" | "Vaani"; text: string };
type SessionResponse = {
  url?: string;
  room?: string;
  token?: string;
  sessionId?: string;
  sipCallId?: string;
  participantIdentity?: string;
  callControlToken?: string;
  leadId?: string;
  leadName?: string;
  message?: string;
  persistence?: "database" | "test_tables" | "local";
};
type LocalLeadCapture = {
  name: string;
  transport: "browser" | "phone";
  budget?: string;
  intent?: "Invest" | "Residential";
  siteVisitConfirmed?: boolean;
  siteVisitTime?: string;
};
type PhoneCallControl = { room: string; participantIdentity: string; token: string };

type Props = {
  projects: Project[];
  /** Present only on the tenant-scoped admin route. */
  clientId?: string;
};

/** Browser and phone control surface for the production Vaani LiveKit agent. */
export function VaaniVoiceWorkspace({ projects, clientId }: Props) {
  const router = useRouter();
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [browserLeadName, setBrowserLeadName] = useState("");
  const [browserLeadPhone, setBrowserLeadPhone] = useState("");
  const [phoneLeadName, setPhoneLeadName] = useState("");
  const [phoneLeadPhone, setPhoneLeadPhone] = useState("");
  const [status, setStatus] = useState("Ready");
  const [lines, setLines] = useState<Line[]>([]);
  const [connected, setConnected] = useState(false);
  const [sessionId, setSessionId] = useState("");
  const [phoneStatus, setPhoneStatus] = useState("");
  const [monitoringPhone, setMonitoringPhone] = useState(false);
  const [phoneCallControl, setPhoneCallControl] = useState<PhoneCallControl | null>(null);
  const [phoneCallActive, setPhoneCallActive] = useState(false);
  const [localOnly, setLocalOnly] = useState(false);
  const [localCapture, setLocalCapture] = useState<LocalLeadCapture | null>(null);
  const roomRef = useRef<Room | null>(null);
  const phoneMonitorRef = useRef<Room | null>(null);
  const callerTranscriptRef = useRef<string[]>([]);
  const transcriptSegmentIdsRef = useRef<Set<string>>(new Set());
  const audioContainer = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!phoneCallControl) return;
    let stopped = false;
    const checkCallState = async () => {
      try {
        const response = await fetch("/api/voice/vobiz/status", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            room: phoneCallControl.room,
            participantIdentity: phoneCallControl.participantIdentity,
            controlToken: phoneCallControl.token,
            clientId,
          }),
        });
        const result = (await response.json().catch(() => ({}))) as { active?: boolean };
        if (stopped || !response.ok || result.active) return;
        setPhoneCallActive(false);
        setPhoneCallControl(null);
        setPhoneStatus("Phone call ended. The transcript remains in voice_calls and on this page.");
      } catch {
        // A temporary dashboard/network error must never mark a live phone call as ended.
      }
    };
    void checkCallState();
    const interval = window.setInterval(() => void checkCallState(), 2000);
    return () => {
      stopped = true;
      window.clearInterval(interval);
    };
  }, [clientId, phoneCallControl]);

  function appendTranscript(segments: TranscriptionSegment[], participant?: Participant) {
    const finalSegments = segments
      .filter((segment) => segment.final && segment.text.trim())
      .filter((segment) => {
        const id = `${participant?.identity || "unknown"}:${segment.id}`;
        if (transcriptSegmentIdsRef.current.has(id)) return false;
        transcriptSegmentIdsRef.current.add(id);
        return true;
      });
    const text = finalSegments
      .map((segment) => segment.text.trim())
      .join(" ");
    if (!text) return;
    const speaker: Line["speaker"] = participant?.isAgent
      ? "Vaani"
      : participant?.identity.startsWith("voice-")
        ? "Caller"
        : "You";
    setLines((old) => [...old, { speaker, text }]);
    // Browser callers are "You"; outbound SIP callers are "Caller". Never
    // extract from Vaani's text, as that would turn suggestions into facts.
    if (speaker !== "You" && speaker !== "Caller") return;
    callerTranscriptRef.current.push(text);
    const details = extractLocalTranscriptDetails(callerTranscriptRef.current.join("\n"));
    setLocalCapture((current) => current ? {
      ...current,
      ...(details.name ? { name: details.name } : {}),
      ...(details.budget ? { budget: details.budget } : {}),
      ...(details.intent ? { intent: details.intent } : {}),
      siteVisitConfirmed: details.siteVisitConfirmed,
      ...(details.siteVisitTime ? { siteVisitTime: details.siteVisitTime } : {}),
    } : current);
  }

  function attachAudio(track: RemoteTrack) {
    if (track.kind !== Track.Kind.Audio || !audioContainer.current) return;
    const element = track.attach();
    element.setAttribute("data-livekit-audio", "true");
    element.autoplay = true;
    element.setAttribute("playsinline", "true");
    element.style.position = "fixed";
    element.style.left = "-10000px";
    element.style.width = "1px";
    element.style.height = "1px";
    audioContainer.current.appendChild(element);
    void element.play().catch(() => setStatus("Audio is blocked. Tap Start Vaani again and allow browser audio."));
  }

  function detachAudio(track: RemoteTrack) {
    track.detach().forEach((element) => element.remove());
  }

  async function endSession() {
    const room = roomRef.current;
    roomRef.current = null;
    setConnected(false);
    setSessionId("");
    if (room) await room.disconnect(true);
    audioContainer.current?.replaceChildren();
    setStatus(localOnly ? "Disconnected. This fallback session was not saved." : "Disconnected. Final transcript turns remain in voice_calls.");
    try {
      router.refresh();
    } catch {
      // Ignore if unmounted
    }
  }

  async function start() {
    if (!projectId) return setStatus("Choose a project first.");
    if (!browserLeadName.trim()) return setStatus("Enter the contact name first.");
    const normalizedPhone = browserLeadPhone.trim().replace(/[\s().-]/g, "");
    if (!/^\+[1-9]\d{7,14}$/.test(normalizedPhone)) return setStatus("Enter the phone in E.164 format, for example +919876543210.");
    if (roomRef.current) return;

    try {
      setLines([]);
      callerTranscriptRef.current = [];
      transcriptSegmentIdsRef.current = new Set();
      setLocalOnly(false);
      setLocalCapture({
        name: browserLeadName.trim(),
        transport: "browser",
      });
      setStatus("Starting secure LiveKit session…");
      const selectedProject = projects.find((project) => project.id === projectId);
      const response = await fetch("/api/voice/livekit/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          projectName: selectedProject?.name,
          leadName: browserLeadName.trim(),
          leadPhone: normalizedPhone,
          clientId,
        }),
      });
      const session = (await response.json()) as SessionResponse;
      if (!response.ok || !session.url || !session.token) throw new Error(session.message || "Could not create a LiveKit session.");
      const isLocalOnly = session.persistence === "local";
      setLocalOnly(isLocalOnly);

      const room = new Room({ adaptiveStream: true, dynacast: true });
      roomRef.current = room;
      room.on(RoomEvent.TrackSubscribed, attachAudio);
      room.on(RoomEvent.TrackUnsubscribed, detachAudio);
      room.on(RoomEvent.TranscriptionReceived, appendTranscript);
      room.on(RoomEvent.Disconnected, () => {
        if (roomRef.current === room) {
          roomRef.current = null;
          setConnected(false);
          setSessionId("");
          setStatus("LiveKit agent disconnected.");
        }
      });

      await room.connect(session.url, session.token);
      await room.startAudio();
      await room.localParticipant.setMicrophoneEnabled(true, {
        autoGainControl: true,
        noiseSuppression: false,
        echoCancellation: true,
        latency: 0.01,
      });
      room.remoteParticipants.forEach((participant) =>
        participant.trackPublications.forEach((publication) => {
          if (publication.track) attachAudio(publication.track);
        }),
      );
      setSessionId(session.sessionId || "");
      setConnected(true);
      setStatus(
        isLocalOnly
          ? "Connected — local-only test. The transcript and captured contact details appear below; no CRM or Supabase data is being changed."
          : `Connected — transcript turns are going to voice_calls. The leads_test row and any confirmed site visit are created when the conversation ends.`,
      );
    } catch (error) {
      await endSession();
      setStatus(error instanceof Error ? error.message : "Could not start Vaani.");
    }
  }

  async function callPhone() {
    const normalizedPhone = phoneLeadPhone.trim().replace(/[\s().-]/g, "");
    const selectedProject = projects.find((project) => project.id === projectId);
    if (roomRef.current) return setPhoneStatus("End the browser conversation before starting a phone call.");
    if (phoneMonitorRef.current || phoneCallActive) return setPhoneStatus("A phone call is already being monitored. Stop its transcript monitor before starting another call.");
    if (!projectId || !phoneLeadName.trim()) return setPhoneStatus("Enter the contact name and choose a project first.");
    if (!/^\+[1-9]\d{7,14}$/.test(normalizedPhone)) {
      return setPhoneStatus("Enter a valid phone number in E.164 format, for example +919876543210.");
    }
    const targetName = phoneLeadName.trim();
    if (!window.confirm(`Call ${targetName} at ${normalizedPhone} with Vaani? This is a billable call.`)) return;
    setPhoneStatus("Opening the transcript record, placing the call, and starting its monitor…");
    try {
      const response = await fetch("/api/voice/vobiz/dial", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          customPhone: normalizedPhone,
          customName: targetName,
          projectId,
          projectName: selectedProject?.name,
          clientId,
          confirm: true,
        }),
      });
      const session = (await response.json().catch(() => ({}))) as SessionResponse;
      if (!response.ok || !session.url || !session.token) throw new Error(session.message || "Could not start the phone call.");

      // This is a passive data monitor, not a browser voice session. It never
      // opens the microphone, subscribes to/playbacks call audio, or starts a
      // second Vaani agent; it only receives the LiveKit transcript events.
      const room = new Room({ adaptiveStream: true, dynacast: true });
      phoneMonitorRef.current = room;
      room.on(RoomEvent.TranscriptionReceived, appendTranscript);
      room.on(RoomEvent.Disconnected, () => {
        if (phoneMonitorRef.current === room) {
          phoneMonitorRef.current = null;
          setPhoneCallControl(null);
          setPhoneCallActive(false);
          setMonitoringPhone(false);
          setPhoneStatus("Phone transcript monitor disconnected. The call itself may still be active.");
        }
      });
      setLines([]);
      callerTranscriptRef.current = [];
      transcriptSegmentIdsRef.current = new Set();
      setLocalCapture({ name: targetName, transport: "phone" });
      setLocalOnly(session.persistence === "local");
      await room.connect(session.url, session.token, { autoSubscribe: false });
      const callControl = session.room && session.participantIdentity && session.callControlToken
        ? { room: session.room, participantIdentity: session.participantIdentity, token: session.callControlToken }
        : null;
      setPhoneCallControl(callControl);
      setPhoneCallActive(Boolean(callControl));
      setMonitoringPhone(true);
      setPhoneStatus(`Vobiz SIP dial accepted${session.sipCallId ? ` · call ID ${session.sipCallId}` : ""}. Waiting for ${normalizedPhone} to ring; transcript only is shown below.`);
    } catch (error) {
      const room = phoneMonitorRef.current;
      phoneMonitorRef.current = null;
      setPhoneCallControl(null);
      setPhoneCallActive(false);
      setMonitoringPhone(false);
      if (room) await room.disconnect(true);
      setPhoneStatus(error instanceof Error ? error.message : "Could not start the phone call.");
    }
  }

  async function stopPhoneMonitor() {
    const room = phoneMonitorRef.current;
    phoneMonitorRef.current = null;
    setMonitoringPhone(false);
    if (room) await room.disconnect(true);
    setPhoneStatus("Transcript monitor stopped. This does not end the phone call.");
  }

  async function endPhoneCall() {
    const control = phoneCallControl;
    if (!control) return setPhoneStatus("This local phone call cannot be ended from the dashboard. Let Vaani close it or wait for the caller to hang up.");
    if (!window.confirm("End the active Vaani phone call now?")) return;
    setPhoneStatus("Ending the phone call…");
    try {
      const response = await fetch("/api/voice/vobiz/hangup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ room: control.room, participantIdentity: control.participantIdentity, controlToken: control.token, clientId }),
      });
      const result = (await response.json().catch(() => ({}))) as { message?: string };
      if (!response.ok) throw new Error(result.message || "Could not end the phone call.");
      setPhoneCallControl(null);
      setPhoneCallActive(false);
      setPhoneStatus("Phone call ended. The transcript remains in voice_calls and on this page.");
    } catch (error) {
      setPhoneStatus(error instanceof Error ? error.message : "Could not end the phone call.");
    }
  }

  const leadPayload = localCapture
    ? JSON.stringify({
        name: localCapture.name,
        phone: (localCapture.transport === "phone" ? phoneLeadPhone : browserLeadPhone).trim().replace(/[\s().-]/g, "") || null,
        budget: localCapture.budget || null,
        intent: localCapture.intent || null,
        site_visit_confirmed: Boolean(localCapture.siteVisitConfirmed),
        site_visit_time: localCapture.siteVisitConfirmed ? localCapture.siteVisitTime || null : null,
        source: "Vaani Voice",
        transport: localCapture.transport,
      }, null, 2)
    : "";

  return (
    <section className="space-y-5 text-white">
      <header className="rounded-2xl border border-violet-400/25 bg-gradient-to-br from-violet-500/15 via-[#111] to-[#0D0D0D] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-violet-300">LiveKit · Vaani</p>
            <h1 className="mt-1 flex items-center gap-2 text-2xl font-semibold"><Mic className="text-violet-300" size={23} />Vaani Voice Agent</h1>
            <p className="mt-2 max-w-2xl text-sm text-[#b5b5b5]">Aakash Greens browser testing and billable phone calls with test-table persistence.</p>
          </div>
          <div className="rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-100"><ShieldCheck className="mr-1 inline" size={14} />Tenant-scoped</div>
        </div>
      </header>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(360px,0.9fr)]">
        <div className="space-y-4 rounded-xl border border-[#1A1A1A] bg-[#0D0D0D] p-5">
          <div className="flex items-center gap-2"><Mic size={18} className="text-violet-300" /><h2 className="font-semibold">Browser conversation</h2></div>
          <label className="block text-sm"><span className="mb-1.5 block text-[#c4c4c4]">Read-only project context</span><select value={projectId} onChange={(event) => setProjectId(event.target.value)} disabled className="w-full rounded-lg border border-[#444] bg-[#111] px-3 py-2 text-white disabled:opacity-80">{projects.length ? projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>) : <option value="">No active Aakash Greens project</option>}</select></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm"><span className="mb-1.5 block text-[#c4c4c4]">Contact name</span><input value={browserLeadName} onChange={(event) => setBrowserLeadName(event.target.value)} disabled={connected} maxLength={120} placeholder="e.g. Akash Greens" className="w-full rounded-lg border border-[#444] bg-[#111] px-3 py-2 text-white placeholder:text-[#737373]" /></label>
            <label className="block text-sm"><span className="mb-1.5 block text-[#c4c4c4]">Phone (required)</span><input value={browserLeadPhone} onChange={(event) => setBrowserLeadPhone(event.target.value)} disabled={connected} type="tel" inputMode="tel" placeholder="+919876543210" className="w-full rounded-lg border border-[#444] bg-[#111] px-3 py-2 text-white placeholder:text-[#737373]" /></label>
          </div>
          <p className="text-xs text-[#888]">Starting opens only a voice_calls transcript. The leads_test row is created after the conversation ends. Vaani uses only the read-only Aakash Greens plot facts.</p>
          <div className="flex flex-wrap gap-2"><button onClick={() => void start()} disabled={connected || !projectId} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium disabled:opacity-50">Start Vaani</button><button onClick={() => void endSession()} disabled={!connected} className="rounded-lg border border-[#444] px-4 py-2 text-sm disabled:opacity-50">End session</button>{sessionId ? <span className="self-center text-xs text-[#777]">Session {sessionId.slice(0, 8)}</span> : null}</div>
          <p className="rounded-lg bg-[#111] p-3 text-sm text-[#d4d4d4]">{status}</p>
          <div ref={audioContainer} aria-hidden="true" className="pointer-events-none absolute h-px w-px overflow-hidden" />
          <div className="min-h-56 max-h-[28rem] space-y-3 overflow-auto rounded-lg border border-[#252525] bg-[#111] p-4 text-sm">{lines.length ? lines.map((line, index) => <p key={`${line.speaker}-${index}`}><span className={line.speaker === "You" ? "text-violet-300" : "text-emerald-300"}>{line.speaker}:</span> {line.text}</p>) : <p className="text-[#737373]">Start Vaani, allow the microphone, and speak normally.</p>}</div>
          {localCapture ? <><div className="rounded-lg border border-violet-400/30 bg-violet-500/[0.06] p-4 text-sm" aria-live="polite"><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium text-violet-100">Potential lead capture output</p><span className="rounded-full border border-violet-400/30 px-2 py-0.5 text-[11px] text-violet-200">Live transcript preview</span></div><p className="mt-2 text-[#f1efff]">{localCapture.name}</p><p className="mt-1 text-xs text-[#aaa]">{localCapture.transport === "phone" ? "Phone" : "Browser"} contact · caller-stated details appear as they speak.</p><dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2"><div><dt className="text-[#999]">Budget amount</dt><dd className="mt-0.5 text-white">{localCapture.budget || "Listening…"}</dd></div><div><dt className="text-[#999]">Intent</dt><dd className="mt-0.5 text-white">{localCapture.intent || "Listening…"}</dd></div><div><dt className="text-[#999]">Site visit confirmed?</dt><dd className="mt-0.5 text-white">{localCapture.siteVisitConfirmed ? "Y" : "N"}</dd></div>{localCapture.siteVisitConfirmed ? <div><dt className="text-[#999]">Site visit time</dt><dd className="mt-0.5 text-white">{localCapture.siteVisitTime || "Awaiting exact time…"}</dd></div> : null}</dl><p className="mt-3 text-xs text-violet-100/80">Final turns are saved to voice_calls during the session. Lead details and a confirmed visit are held there until the conversation ends.</p></div><div className="rounded-lg border border-[#303030] bg-[#0A0A0A] p-4"><div className="flex items-center justify-between gap-2"><p className="text-sm font-medium text-[#ececec]">Lead payload</p><span className="text-[11px] text-[#999]">Post-call test-table preview</span></div><pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-md bg-black/35 p-3 font-mono text-xs leading-5 text-emerald-100">{leadPayload}</pre></div></> : null}
        </div>

        <div className="space-y-4 rounded-xl border border-emerald-400/25 bg-emerald-500/[0.04] p-5">
          <div className="flex items-center gap-2"><PhoneCall size={18} className="text-emerald-300" /><h2 className="font-semibold">Call a phone</h2></div>
          <p className="text-xs text-[#aaa]">Vaani calls the supplied number after confirmation. This page receives only the live transcript; it does not start a browser voice session, microphone, or call audio.</p>
          <div className="grid gap-2"><input value={phoneLeadName} onChange={(event) => setPhoneLeadName(event.target.value)} type="text" maxLength={120} placeholder="Contact name" aria-label="Phone contact name" className="rounded-lg border border-[#444] bg-[#111] px-3 py-2 text-sm text-white placeholder:text-[#737373]" /><input value={phoneLeadPhone} onChange={(event) => setPhoneLeadPhone(event.target.value)} type="tel" inputMode="tel" autoComplete="tel" placeholder="Phone: +919876543210" aria-label="Phone contact number" className="rounded-lg border border-[#444] bg-[#111] px-3 py-2 text-sm text-white placeholder:text-[#737373]" /></div>
          <div className="flex flex-wrap gap-2"><button onClick={() => void callPhone()} disabled={connected || monitoringPhone || phoneCallActive || !projectId || !phoneLeadName.trim() || !phoneLeadPhone.trim()} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">Call with Vaani</button>{phoneCallActive ? <button onClick={() => void endPhoneCall()} className="rounded-lg border border-rose-400/50 px-4 py-2 text-sm text-rose-100">End phone call</button> : null}{monitoringPhone ? <button onClick={() => void stopPhoneMonitor()} className="rounded-lg border border-[#444] px-4 py-2 text-sm">Stop transcript monitor</button> : null}</div>
          {phoneStatus ? <p className="rounded-lg border border-emerald-400/20 bg-[#111] p-3 text-xs text-emerald-100">{phoneStatus}</p> : null}
          <div className="rounded-lg border border-[#303030] bg-[#111] p-3 text-xs text-[#aaa]"><TestTube2 className="mr-1 inline text-violet-300" size={14} />Phone mode records voice_calls while the call is active. After it ends, the worker creates/reuses leads_test and writes any confirmed slot to site_visits_test. Production tables are not changed.</div>
        </div>
      </div>
    </section>
  );
}

/** Backward-compatible name for old imports while routes redirect to /dashboard/voice. */
export const RumikVaaniLab = VaaniVoiceWorkspace;
