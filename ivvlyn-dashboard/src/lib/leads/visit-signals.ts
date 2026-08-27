/**
 * Visit and Callback intent detection from single messages and multi-turn WhatsApp threads.
 */

import { normButtonText } from "@/lib/leads/message-text";

export type VisitChatLine = {
  message_body?: string | null;
  created_at?: string | null;
  sender_type?: string | null;
  direction?: string | null;
};

function norm(raw: string): string {
  return normButtonText(raw);
}

export function hasDaypart(text: string): boolean {
  return /\b(dopahar|दोपहर|afternoon|subah|morning|shaam|sham|evening|din me|din mein)\b/i.test(text);
}

export function hasVisitDay(text: string): boolean {
  return (
    /\b(tomorrow|today|kal|parso|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday|shanivar|ravivar|somwar|mangalwar|budhwar|guruwar|shukrwar)\b/i.test(
      text,
    ) || /\b(sat|sun|mon|tue|wed|thu|fri)\b/i.test(text)
  );
}

export function hasVisitTime(text: string): boolean {
  return (
    /\b(\d{1,2})\s*(?:am|pm|baje|baj)\b/i.test(text) ||
    /\b\d{1,2}:\d{2}\b/.test(text) ||
    hasDaypart(text)
  );
}

export const CALLBACK_INTENT_PATTERN =
  /\b(call\s*back|callback|call\s*me|phone\s*karo|phone\s*kar(?:wa|va|a|o)?\s*do|call\s*karo|call\s*kar(?:wa|va|a|o)?\s*do|call\s*krwa\s*do|call\s*kra\s*do|call\s*chahiye|call\s*back\s*chahiye|baat\s*kar(?:wa|va|a|o)?\s*do|baat\s*karni\s*hai|baat\s*karna\s*hai|sales(?:\s*person|\s*executive|\s*team|\s*head|\s*guy)?\s*se\s*baat|connect\s*(?:to|with)?\s*sales|speak\s*to\s*sales|talk\s*to\s*sales|sales\s*(?:se|team\s*se)\s*(?:call|baat)|human\s*agent|connect\s*agent|call\s*lagao|call\s*karwao)\b/i;

export function hasCallbackIntent(text: string): boolean {
  const t = norm(text);
  if (!t) return false;
  return (
    CALLBACK_INTENT_PATTERN.test(t) ||
    /^(call|call\.|call!|callback)\s*$/i.test(t.trim()) ||
    /\b(?:i\s*(?:am|'m)\s*)?(?:free|available)\s*(?:abhi|now|right\s*now|hu|hoon|hun)?\b/i.test(t) ||
    /(?:अभी|abhi)\s*(?:भी\s*)?(?:फ्री|free|available)/i.test(t) ||
    /(?:कॉल\s*बैक|कॉल\s*करो|बात\s*कर(?:वा)?\s*दो|बात\s*करनी\s*hai|बात\s*करनी\s*है)/i.test(t)
  );
}

export const VISIT_INTENT_PATTERN =
  /\b(site\s*visit|visit\s*the\s*site|schedule\s*visit|book\s*visit|site\s*dekhna\s*hai|site\s*dekh|plot\s*dekh|flat\s*dekh|property\s*dekh|kab\s*aa\s*sakte|when\s*can\s*i\s*visit|come\s*and\s*see|site\s*par|site\s*pe|visit\s*karenge|visit\s*karna)\b/i;

export function hasExplicitVisitIntent(text: string): boolean {
  const t = norm(text);
  if (!t) return false;
  return VISIT_INTENT_PATTERN.test(t);
}

export function isVaaniCallbackPrompt(text: string): boolean {
  const t = norm(text);
  if (!t) return false;
  return (
    /\b(callback|call\s*back|call\s*arrange|arrange\s*a\s*call|call\s*karein|call\s*karenge|sales\s*team\s*call|sales\s*head\s*ko|kaun-sa\s*time\s*best|kaunsa\s*time\s*best|time\s*for\s*call|convenient\s*time\s*for\s*a\s*call)\b/i.test(
      t,
    )
  );
}

export function isVaaniVisitPrompt(text: string): boolean {
  const t = norm(text);
  if (!t) return false;
  return (
    /\b(site\s*visit\s*schedule|site\s*visit\s*plan|site\s*par\s*receive|site\s*dekhne\s*kab|visit\s*ke\s*liye\s*kab|site\s*visit\s*fix)\b/i.test(
      t,
    )
  );
}

/** Firm slot in a single inbound message (explicit visit commitment with day/time). */
export function hasFirmVisitSchedule(raw: string): boolean {
  const text = norm(raw);
  if (!text) return false;
  if (hasCallbackIntent(text)) return false;
  if (
    (/din/i.test(text) && /(ek|एक|1[\s-]*2|do|दो)/i.test(text) && /\bdekh/i.test(text)) ||
    /din\s+mein\s+dekh/i.test(text)
  ) {
    return false;
  }
  const hasDay = hasVisitDay(text);
  const hasTime = hasVisitTime(text);
  const explicitBook = /\b(book|schedule)\s*(a\s*)?(site\s*)?visit\b/i.test(text);
  const hasVisitWord = hasExplicitVisitIntent(text);
  if (explicitBook && (hasDay || hasTime)) return true;
  if (hasVisitWord && (hasDay || hasTime)) return true;
  return false;
}

function isLeadMessage(m: VisitChatLine): boolean {
  const d = String(m.direction ?? "").toLowerCase();
  return d === "inbound" || d === "in" || m.sender_type === "lead" || m.sender_type === "customer";
}

function isBotMessage(m: VisitChatLine): boolean {
  const d = String(m.direction ?? "").toLowerCase();
  return d === "outbound" || m.sender_type === "vaani_ai" || m.sender_type === "automated";
}

export type ThreadIntentContext = {
  activeFlow: "callback" | "site_visit" | "general";
  callbackRequested: boolean;
  callbackTimeText: string | null;
  visitRequested: boolean;
  visitFirmSchedule: boolean;
};

export function resolveThreadContext(messages: VisitChatLine[]): ThreadIntentContext {
  const ordered = [...messages].sort(
    (a, b) => new Date(a.created_at ?? 0).getTime() - new Date(b.created_at ?? 0).getTime(),
  );

  let activeFlow: "callback" | "site_visit" | "general" = "general";
  let callbackRequested = false;
  let callbackTimeText: string | null = null;
  let visitRequested = false;
  let visitFirmSchedule = false;

  for (let i = 0; i < ordered.length; i++) {
    const m = ordered[i];
    const isLead = isLeadMessage(m);
    const body = String(m.message_body ?? "").trim();
    if (!body) continue;

    if (isLead) {
      if (hasCallbackIntent(body)) {
        activeFlow = "callback";
        callbackRequested = true;
        if (hasVisitDay(body) || hasVisitTime(body)) {
          callbackTimeText = body;
        } else if (!callbackTimeText) {
          callbackTimeText = "Callback requested (time pending)";
        }
      } else if (hasExplicitVisitIntent(body)) {
        activeFlow = "site_visit";
        visitRequested = true;
        if (hasVisitDay(body) && hasVisitTime(body)) {
          visitFirmSchedule = true;
        }
      } else if (hasVisitDay(body) || hasVisitTime(body)) {
        if (activeFlow === "callback") {
          callbackRequested = true;
          callbackTimeText = body;
        } else if (activeFlow === "site_visit") {
          if (hasVisitDay(body) && hasVisitTime(body)) {
            visitFirmSchedule = true;
          }
        }
      }
    } else {
      if (isVaaniCallbackPrompt(body)) {
        activeFlow = "callback";
        callbackRequested = true;
        if (!callbackTimeText) {
          callbackTimeText = "Callback requested (time pending)";
        }
      } else if (isVaaniVisitPrompt(body)) {
        activeFlow = "site_visit";
      }
    }
  }

  return {
    activeFlow,
    callbackRequested,
    callbackTimeText,
    visitRequested,
    visitFirmSchedule,
  };
}

/** Multi-turn booking confirmation: Only returns true if thread confirmed a site visit. */
export function hasFirmVisitScheduleInThread(messages: VisitChatLine[]): boolean {
  if (!messages.length) return false;
  const ctx = resolveThreadContext(messages);
  return ctx.visitFirmSchedule;
}
