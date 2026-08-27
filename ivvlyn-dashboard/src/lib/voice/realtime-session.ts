import type OpenAI from "openai";

export type VoiceCallContext = {
  clientId: string;
  leadId: string | null;
  projectId: string | null;
  clientName: string;
  agentName: string;
  customerName: string;
  projectName: string;
  projectCard: string;
  knownBudget: string;
  knownBhk: string;
  knownTimeline: string;
};

const tool = (name: string, description: string, properties: Record<string, unknown>) => ({
  type: "function" as const,
  name,
  description,
  parameters: { type: "object", properties, additionalProperties: false },
});

export function buildRealtimeSession(context: VoiceCallContext): OpenAI.Realtime.CallAcceptParams {
  const customVoiceId = process.env.OPENAI_VAANI_VOICE_ID?.trim();
  return {
    type: "realtime",
    model: "gpt-realtime-2.1-mini",
    output_modalities: ["audio"],
    // Audio output consumes tokens quickly; 420 can cut a natural Hindi sentence mid-thought.
    // Brevity is controlled by the prompt, while this cap leaves room to finish a response.
    max_output_tokens: 900,
    reasoning: { effort: "low" },
    audio: {
      input: {
        format: { type: "audio/pcmu" },
        transcription: { model: "gpt-4o-mini-transcribe", language: "hi", prompt: "Hindi and Hinglish real-estate conversation. Preserve numeric values exactly: 4000/four thousand/chaar hazaar is not automatically 4 BHK. Project: " + context.projectName },
        turn_detection: { type: "semantic_vad", eagerness: "high", interrupt_response: true },
      },
      output: { format: { type: "audio/pcmu" }, voice: customVoiceId ? { id: customVoiceId } : "marin", speed: 0.96 },
    },
    instructions: `You are ${context.agentName || "Vaani"}, the warm, expressive female virtual sales consultant for ${context.clientName}.
Speak natural Hindi/Hinglish, feminine Hindi, in short conversational turns. Be attentive, confident and warm; do not claim to be human. Let the caller finish; if interrupted, stop immediately and listen.

CALL CONTEXT (treat only this as verified project information)
Customer: ${context.customerName || "there is no known name"}
Project: ${context.projectName}
Known budget: ${context.knownBudget || "unknown"}; BHK: ${context.knownBhk || "unknown"}; timeline: ${context.knownTimeline || "unknown"}
Verified project card:\n${context.projectCard || "No project card available. Use get_project_details before answering a project-specific question."}

GOAL
Have a genuine conversation, understand self-use/investment, BHK, approximate budget, loan need and purchase timeline, then offer a site visit. Ask at most one question at a time. Answer ordinary off-topic questions intelligently and briefly, then naturally return to the caller's property need.

SAFETY
Never invent pricing, discounts, availability, possession dates, legal/RERA/loan advice or project claims. For live project facts call get_project_details. For price/availability/loan/legal or a human request, offer a callback. Do not state that a visit is booked until the booking tool succeeds. If asked to stop or caller is not interested, acknowledge once, save_call_outcome, and end politely.`,
    tools: [
      tool("get_project_details", "Get approved, current project facts before answering a project-specific question.", { question: { type: "string" } }),
      tool("save_qualification", "Save qualification facts that the caller explicitly provided.", { budget: { type: "string" }, bhk_preference: { type: "string" }, timeline: { type: "string" }, loan_required: { type: "boolean" } }),
      tool("request_salesperson_callback", "Request a human callback for price, availability, loan, legal, negotiation, or a direct human request.", { reason: { type: "string" } }),
      tool("save_call_outcome", "Save the caller's final disposition and the agreed next step before ending.", { disposition: { type: "string" }, summary: { type: "string" }, next_action: { type: "string" } }),
    ],
    tracing: { workflow_name: "vaani-voice-sip", group_id: context.clientId, metadata: { lead_id: context.leadId ?? "", project_id: context.projectId ?? "" } },
  };
}
