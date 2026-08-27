export type LocalTranscriptDetails = {
  name?: string;
  budget?: string;
  intent?: "Invest" | "Residential";
  siteVisitConfirmed?: boolean;
  siteVisitTime?: string;
};

const numberWords: Array<[RegExp, string]> = [
  [/\b(?:one|ek)\b|एक/gi, "1"],
  [/\b(?:two|do)\b|दो/gi, "2"],
  [/\b(?:three|teen)\b|तीन/gi, "3"],
  [/\b(?:four|char)\b|चार/gi, "4"],
  [/\b(?:five|paanch)\b|पांच|पाँच/gi, "5"],
  [/\b(?:six|cheh)\b|छह/gi, "6"],
  [/\b(?:seven|saat)\b|सात/gi, "7"],
  [/\b(?:eight|aath)\b|आठ/gi, "8"],
  [/\b(?:nine|nau)\b|नौ/gi, "9"],
  [/\b(?:ten|das)\b|दस/gi, "10"],
];

const weekdayPatterns: Array<[RegExp, string]> = [
  [/\b(?:monday|somvaar|सोमवार)\b/i, "Monday"],
  [/\b(?:tuesday|mangalvaar|मंगलवार)\b/i, "Tuesday"],
  [/\b(?:wednesday|budhvaar|बुधवार)\b/i, "Wednesday"],
  [/\b(?:thursday|guruvaar|गुरुवार)\b/i, "Thursday"],
  [/\b(?:friday|shukravaar|शुक्रवार)\b/i, "Friday"],
  [/\b(?:saturday|shanivaar|शनिवार)\b/i, "Saturday"],
  [/\b(?:sunday|ravivaar|रविवार)\b/i, "Sunday"],
];

function normalise(text: string): string {
  const asciiDigits = text.replace(/[०-९]/g, (digit) => String("०१२३४५६७८९".indexOf(digit)));
  return numberWords.reduce((value, [pattern, replacement]) => value.replace(pattern, replacement), asciiDigits)
    .replace(/\s+/g, " ")
    .trim();
}

function cleanName(value: string | undefined): string | undefined {
  const name = value?.replace(/\b(?:hai|hoon|hun|hूँ|हूँ|हूं|है|ji)\b.*$/i, "").replace(/[.,!?].*$/, "").trim();
  return name && name.length >= 2 && name.length <= 80 ? name : undefined;
}

function detectName(source: string): string | undefined {
  const devanagari = /(?:मेरा नाम|मेरा नाम है)\s+([\p{L}\s]{2,80})(?:है|हूँ|हूं|[.,!?]|$)/u.exec(source)?.[1];
  const latin = /(?:\bmy name is\b|\bmera naam(?: hai)?\b|\bmain hoon\b|\bi(?:'m| am)\b)\s+([a-z][a-z .'-]{1,78})(?:[.,!?]|$)/i.exec(source)?.[1];
  return cleanName(devanagari || latin);
}

function detectSiteVisit(source: string): { confirmed: boolean; time?: string } {
  const normal = normalise(source);
  let day: string | undefined;
  let dayIndex = -1;
  for (const [pattern, label] of weekdayPatterns) {
    const match = pattern.exec(normal);
    if (match && (dayIndex < 0 || match.index < dayIndex)) {
      day = label;
      dayIndex = match.index;
    }
  }
  if (!day) return { confirmed: false };

  const afterDay = normal.slice(dayIndex);
  const beforeDay = normal.slice(Math.max(0, dayIndex - 40), dayIndex);
  const timeMatch = /\b(1[0-2]|[1-9])\s*(?:baje|am|pm)\b|\b(1[0-2]|[1-9])\s*बजे/i.exec(afterDay) || /\b(1[0-2]|[1-9])\s*(?:baje|am|pm)\b|\b(1[0-2]|[1-9])\s*बजे/i.exec(beforeDay);
  const evening = /(?:shaam|शाम|evening)/i.test(afterDay) || /(?:shaam|शाम|evening)/i.test(beforeDay);
  const morning = /(?:subah|सुबह|morning)/i.test(afterDay) || /(?:subah|सुबह|morning)/i.test(beforeDay);
  const hour = timeMatch?.[1] || timeMatch?.[2];
  const time = hour ? `${hour} ${/\bpm\b/i.test(timeMatch?.[0] || "") || evening ? "PM" : /\bam\b/i.test(timeMatch?.[0] || "") || morning ? "AM" : ""}`.trim() : undefined;
  const tail = normal.slice(dayIndex);
  const confirmed = /\b(?:haan|ha|yes|theek hai|thik hai|okay|ok|confirm|confirmed)\b|ठीक है|हां|हाँ/i.test(tail);
  return { confirmed, ...(confirmed ? { time: `${day}${time ? ` · ${time}` : ""}` } : {}) };
}

/**
 * Extracts only caller-stated facts for the local preview. This deliberately
 * runs in the browser: it sends neither transcript nor lead data to Supabase.
 */
export function extractLocalTranscriptDetails(finalCallerTranscript: string): LocalTranscriptDetails {
  const source = normalise(finalCallerTranscript);
  if (!source) return {};
  const amount = /(?:\b(?:budget|bajat)\b\s*(?:is|of|around|about|hai)?\s*)?(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?(?:\s*[-–]\s*\d+(?:\.\d+)?)?\s*(?:lakh|lakhs|lac|lacs|crore|crores|cr|लाख|करोड़))/i.exec(source)?.[1];
  const intent = /\b(?:investment|invest|investor|निवेश)\b/i.test(source)
    ? "Invest"
    : /\b(?:residential|self[- ]?use|rehne|rehna|रहने|रहना)\b/i.test(source)
      ? "Residential"
      : undefined;
  const siteVisit = detectSiteVisit(source);

  return {
    name: detectName(source),
    budget: amount?.replace(/\s+/g, " "),
    intent,
    siteVisitConfirmed: siteVisit.confirmed,
    siteVisitTime: siteVisit.time,
  };
}
