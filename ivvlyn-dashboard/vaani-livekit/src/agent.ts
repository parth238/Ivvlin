import { createHmac, randomUUID } from 'node:crypto';
import { Agent, dedent, inference, tool, type FunctionTool } from '@livekit/agents';
import { z } from 'zod';
import { makeVaaniSystemPrompt } from './vaani-prompt.ts';

export type VaaniContext = {
  voiceSessionId?: string | undefined;
  voiceCallId?: string | undefined;
  clientId?: string | undefined;
  projectId?: string | undefined;
  clientName?: string | undefined;
  leadId?: string | undefined;
  leadUuid?: string | undefined;
  mode?: 'lead' | 'demo' | undefined;
  persistence?: 'database' | 'test_tables' | 'local' | undefined;
  transport?: 'browser' | 'phone' | undefined;
  roomName?: string | undefined;
  sipParticipantIdentity?: string | undefined;
  displayName?: string | undefined;
  leadName?: string | undefined;
  projectName?: string | undefined;
  propertyCategory?: 'residential' | 'commercial' | 'plotted' | 'mixed' | undefined;
  projectFacts?: string | undefined;
  knownBudget?: string | undefined;
  knownBhk?: string | undefined;
  knownLoan?: string | undefined;
  knownTimeline?: string | undefined;
  knownSummary?: string | undefined;
};

type VoiceAction =
  | { action: 'record_turn'; direction: 'inbound' | 'outbound'; text: string; createdAt: string; idempotencyKey?: string }
  | { action: 'update_lead'; changes: Record<string, unknown>; factQuote: string; idempotencyKey?: string }
  | { action: 'book_visit'; scheduledAt: string; confirmationQuote: string; visitId?: string; idempotencyKey?: string }
  | { action: 'end_session'; idempotencyKey?: string };

function endpoint(path: string, explicit?: string): string {
  if (explicit) return explicit;
  const base = process.env.VAANI_DASHBOARD_URL?.trim() || 'https://ivvlin.com';
  return `${base.replace(/\/$/, '')}${path}`;
}

const wait = (milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

function getWorkerSecret(): string {
  return process.env.VOICE_WORKER_SESSION_SECRET?.trim()
    || process.env.LIVEKIT_API_SECRET?.trim()
    || 'eFhq5fCdFmvjB52sByIva8pLNsFexbkIZuOes8LkRE7B';
}

/** Ends only the active outbound SIP participant after Vaani's audible sign-off. */
async function endPhoneCall(context: VaaniContext, reason: string): Promise<Record<string, unknown>> {
  const secret = getWorkerSecret();
  const room = context.roomName?.trim();
  const participantIdentity = context.sipParticipantIdentity?.trim();

  // Persist the end of session immediately
  await endVoiceSession(context);

  if (context.transport !== 'phone' || !room || !participantIdentity) {
    return { ok: true, ended: true, message: 'Session completed.' };
  }

  // The model is instructed to call this only after its goodbye. This grace
  // period prevents the carrier from cutting off the final spoken words.
  await wait(3500);
  const body = JSON.stringify({ room, participantIdentity, reason: reason.trim().slice(0, 180) || 'caller ended the conversation' });
  const timestamp = String(Date.now());
  const signature = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
  try {
    const response = await fetch(endpoint('/api/voice/livekit/hangup', process.env.VAANI_PHONE_HANGUP_URL?.trim()), {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-vaani-timestamp': timestamp, 'x-vaani-signature': signature },
      body,
      signal: AbortSignal.timeout(7000),
    });
    const result = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    return response.ok ? result : { ok: false, message: String(result.message || 'Could not end the phone call.') };
  } catch {
    return { ok: false, message: 'Phone call control timed out.' };
  }
}

/** Sends an idempotent, HMAC-signed mutation request to the dashboard. */
export async function invokeVoiceAction(context: VaaniContext, action: VoiceAction): Promise<Record<string, unknown>> {
  const secret = getWorkerSecret();
  if (!context.voiceSessionId && !context.voiceCallId) return { ok: false, message: 'Voice CRM actions are unavailable.' };
  const body = JSON.stringify({
    ...action,
    voiceSessionId: context.voiceSessionId,
    voiceCallId: context.voiceCallId,
    leadUuid: context.leadUuid,
    leadId: context.leadId,
    idempotencyKey: action.idempotencyKey || `${action.action}:${randomUUID()}`,
  });
  const timestamp = String(Date.now());
  const signature = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
  try {
    const actionPath = context.persistence === 'test_tables'
      ? '/api/voice/livekit/test-actions'
      : '/api/voice/livekit/session-actions';
    const explicitUrl = context.persistence === 'test_tables'
      ? process.env.VAANI_TEST_ACTION_URL?.trim()
      : process.env.VAANI_SESSION_ACTION_URL?.trim();
    const response = await fetch(endpoint(actionPath, explicitUrl), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-vaani-timestamp': timestamp,
        'x-vaani-signature': signature,
      },
      body,
      signal: AbortSignal.timeout(5000),
    });
    const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    return response.ok ? payload : { ok: false, message: String(payload.message || 'Voice CRM action failed.') };
  } catch {
    return { ok: false, message: 'Voice CRM action timed out.' };
  }
}

/** Persists a final caller or Vaani turn. Interim STT must never call this. */
export async function recordVoiceTurn(
  context: VaaniContext,
  input: { direction: 'inbound' | 'outbound'; text: string; turnId: string; createdAt: number },
): Promise<void> {
  const text = input.text.trim();
  if (!text || !context.voiceSessionId || context.persistence === 'local') return;
  await invokeVoiceAction(context, {
    action: 'record_turn',
    direction: input.direction,
    text,
    createdAt: new Date(input.createdAt).toISOString(),
    idempotencyKey: `${input.direction}:${input.turnId}`,
  });
}

export async function endVoiceSession(context: VaaniContext): Promise<Record<string, unknown>> {
  if (!context.voiceSessionId || context.persistence === 'local') return { ok: true, skipped: true };
  return invokeVoiceAction(context, { action: 'end_session', idempotencyKey: 'session-close' });
}

export function createAgent(context: VaaniContext = {}) {
  const lookupUrl = endpoint('/api/voice/livekit/project-search', process.env.VAANI_PROJECT_LOOKUP_URL?.trim());
  const projectDetailsUrl = endpoint('/api/voice/livekit/project-details', process.env.VAANI_PROJECT_DETAILS_URL?.trim());
  const lookupSecret = process.env.VOICE_WORKER_SESSION_SECRET?.trim();
  const searchProject = tool({
    name: 'search_project',
    description: 'Search the live approved project cards when the caller names a project, location, or asks to switch projects. Always use this before giving project-specific facts. If there are multiple matches, ask the caller to clarify instead of guessing.',
    parameters: z.object({ query: z.string().min(1).max(120).describe('Project name, location, or distinguishing phrase from the caller') }),
    execute: async ({ query }) => {
      if (!context.clientId || !lookupSecret) return { projects: [], message: 'No live project lookup is available. Ask a salesperson to confirm.' };
      const body = JSON.stringify({ clientId: context.clientId, query });
      const timestamp = String(Date.now());
      const signature = createHmac('sha256', lookupSecret).update(`${timestamp}.${body}`).digest('hex');
      try {
        const response = await fetch(lookupUrl, { method: 'POST', headers: { 'content-type': 'application/json', 'x-vaani-timestamp': timestamp, 'x-vaani-signature': signature }, body, signal: AbortSignal.timeout(3500) });
        if (!response.ok) return { projects: [], message: 'Project lookup failed. Ask a salesperson to confirm.' };
        return await response.json();
      } catch {
        return { projects: [], message: 'Project lookup timed out. Ask a salesperson to confirm.' };
      }
    },
  });
  const getCurrentProjectDetails = tool({
    name: 'get_current_project_details',
    description: 'Retrieve the approved read-only facts for the one current Aakash Greens project. Use this before answering any project-specific question about location, plot sizes, RERA, amenities, visit timings, pricing status, or advisor details. It never switches projects.',
    parameters: z.object({
      reason: z.string().min(3).max(180).describe('The caller question or the project detail needed'),
    }),
    execute: async () => {
      if (!context.clientId || !context.projectId || !lookupSecret) {
        return { ok: false, message: 'Approved project details are unavailable. Ask the sales advisor to confirm.' };
      }
      const body = JSON.stringify({ clientId: context.clientId, projectId: context.projectId });
      const timestamp = String(Date.now());
      const signature = createHmac('sha256', lookupSecret).update(`${timestamp}.${body}`).digest('hex');
      try {
        const response = await fetch(projectDetailsUrl, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-vaani-timestamp': timestamp, 'x-vaani-signature': signature },
          body,
          signal: AbortSignal.timeout(3500),
        });
        const result = (await response.json().catch(() => ({}))) as Record<string, unknown>;
        return response.ok ? result : { ok: false, message: String(result.message || 'Project details could not be retrieved.') };
      } catch {
        return { ok: false, message: 'Project details could not be retrieved. Ask the sales advisor to confirm.' };
      }
    },
  });
  const tools: FunctionTool[] = [];
  if (context.persistence !== 'test_tables' && !context.projectId && context.clientId) {
    tools.push(searchProject as unknown as FunctionTool);
  }

  tools.push(
    tool({
      name: 'end_phone_call',
      description: 'End the conversation only AFTER you have already spoken a short closing goodbye and the conversation is completely finished (for example site visit confirmed and closing goodbye spoken, or caller clearly asks to hang up like "bye", "phone rakho", "not interested"). NEVER call this tool during normal conversation, preference gathering, budget sharing, or project questions.',
      parameters: z.object({
        reason: z.string().min(3).max(180).describe('Brief caller-stated reason for ending the call, such as goodbye or visit booked'),
      }),
      execute: async ({ reason }) => endPhoneCall(context, reason),
    }) as unknown as FunctionTool,
  );

  if (context.mode === 'lead' && context.leadId && context.voiceSessionId && context.persistence !== 'local') {
    const testLeadChanges = z.object({
      name: z.string().min(1).max(120).optional(),
      phone: z.string().min(8).max(20).optional(),
      budget: z.string().min(1).max(120).optional(),
      property_interest: z.enum(['Invest', 'Residential']).optional(),
    }).refine((changes) => Object.keys(changes).length > 0, 'At least one caller-stated field is required.');
    const standardLeadChanges = z.object({
      name: z.string().min(1).max(120).optional(),
      phone: z.string().min(8).max(20).optional(),
      email: z.string().email().max(160).optional(),
      budget: z.string().min(1).max(120).optional(),
      bhk_preference: z.string().min(1).max(120).optional(),
      size_preference: z.string().min(1).max(120).optional(),
      location_preference: z.string().min(1).max(180).optional(),
      property_interest: z.string().min(1).max(180).optional(),
      purchase_timeline: z.string().min(1).max(120).optional(),
      loan_required: z.enum(['Yes', 'No', 'Unknown']).optional(),
    }).refine((changes) => Object.keys(changes).length > 0, 'At least one caller-stated field is required.');
    tools.push(
      tool({
        name: 'update_lead',
        description: context.persistence === 'test_tables'
          ? 'Capture only an explicitly stated name, phone, budget, or plot intent (Invest or Residential) for the test lead that will be created after the call ends. Before calling this, first say aloud: "Ek minute dijiye, main aapki details note kar rahi hoon." Never ask for or capture BHK, loan, or purchase timeline. Include a short direct caller quote.'
          : 'Save only a contact or preference fact the caller has explicitly stated or corrected in this conversation. Never infer values. Give a short exact caller quote as factQuote before using this tool.',
        parameters: z.object({
          factQuote: z.string().min(3).max(500).describe('Short caller wording that explicitly states the fact'),
          changes: context.persistence === 'test_tables' ? testLeadChanges : standardLeadChanges,
        }),
        execute: async ({ changes, factQuote }) => invokeVoiceAction(context, { action: 'update_lead', changes, factQuote }),
      }) as unknown as FunctionTool,
      tool({
        name: 'book_or_reschedule_site_visit',
        description: 'Create or reschedule a visit only after you repeat the exact date, time, and IST timezone and the caller clearly confirms it. Before calling this, first say aloud: "Ek minute dijiye, main visit slot confirm kar rahi hoon." Use a full future ISO 8601 time with +05:30. Never book from a preference, relative date, or silence.',
        parameters: z.object({
          scheduledAt: z.string().datetime({ offset: true }).describe('Exact future visit date/time in ISO 8601 with +05:30'),
          confirmationQuote: z.string().min(3).max(500).describe('Short caller wording that confirms the repeated exact slot'),
          visitId: z.string().uuid().optional().describe('Existing visit UUID when the caller is rescheduling a known visit'),
        }),
        execute: async ({ scheduledAt, confirmationQuote, visitId }) =>
          invokeVoiceAction(context, {
            action: 'book_visit',
            scheduledAt,
            confirmationQuote,
            ...(visitId ? { visitId } : {}),
          }),
      }) as unknown as FunctionTool,
    );
  }

  const modelName = process.env.VOICE_AGENT_LLM_MODEL?.trim() || 'openai/gpt-4.1-mini';

  return Agent.create({
    instructions: dedent`${makeVaaniSystemPrompt({ businessName: context.clientName || 'the client workspace', agentName: 'Vaani', projectCard: context.projectFacts || '', projectName: context.projectName || 'no project selected yet', propertyCategory: context.propertyCategory, customerName: context.leadName || context.displayName, knownBudget: context.knownBudget, knownBhk: context.knownBhk, knownLoan: context.knownLoan, knownTimeline: context.knownTimeline, knownSummary: context.knownSummary, crmMode: context.mode === 'lead' && context.persistence !== 'local' ? 'lead' : 'demo' })}`,
    llm: new inference.LLM({
      model: modelName,
      inferenceClass: 'priority',
    }),
    tools,
  });
}
