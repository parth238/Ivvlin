export type CrmDataMode = "demo" | "prod";

/** Production client dashboards must read the live CRM tables. */
export const CRM_DATA_MODE: CrmDataMode = "prod";
export const CRM_PROD_MODE_ENABLED = true;

/** 26 Aug 2026, 00:00:00 in Asia/Kolkata, represented as an exact UTC instant. */
export const VOICE_CALLS_DEMO_CUTOFF_ISO = "2026-08-25T18:30:00.000Z";
