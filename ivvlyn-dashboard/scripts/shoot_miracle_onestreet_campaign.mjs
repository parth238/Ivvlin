import { createClient } from "@supabase/supabase-js";
import { readFileSync, writeFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");

const envLines = readFileSync(resolve(root, ".env.local"), "utf8").split("\n");
const env = {};
for (const line of envLines) {
  const t = line.trim();
  if (t && !t.startsWith("#") && t.includes("=")) {
    const [k, ...v] = t.split("=");
    env[k.trim()] = v.join("=").trim().replace(/^["']|["']$/g, "");
  }
}

const sspId = env.SSP_CLIENT_ID || "370d4053-be24-4368-8f8b-68d8d9da4b03";
const interaktKey = env.INTERAKT_API_KEY;
const authHeader = `Basic ${interaktKey}`;

const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function sanitizeValue(val) {
  let s = String(val || "");
  s = s.replace(/[\t\r\n]+/g, " ");
  s = s.replace(/ {3,}/g, "  ");
  return s.trim().slice(0, 1024);
}

async function sendInteraktTemplate(phone, templateName, bodyValues, headerUrl = null) {
  const url = "https://api.interakt.ai/v1/public/message/";
  const payload = {
    countryCode: "+91",
    phoneNumber: phone.startsWith("91") ? phone.slice(2) : phone,
    type: "Template",
    template: {
      name: templateName,
      languageCode: "en",
      bodyValues: bodyValues.map(sanitizeValue),
    },
  };

  if (headerUrl) {
    payload.template.headerValues = [headerUrl];
  }

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok && data.result) {
      return { ok: true, id: data.id || "SUCCESS", status: res.status };
    } else {
      return { ok: false, status: res.status, error: data.message || JSON.stringify(data) };
    }
  } catch (err) {
    return { ok: false, status: 0, error: err.message };
  }
}

async function main() {
  console.log("=== STARTING SSP MIRACLE & ONE STREET CAMPAIGN SHOOT ===");
  console.log(`Tenant Client ID: ${sspId}`);
  console.log(`Time: ${new Date().toISOString()}`);

  let allLeads = [];
  let page = 0;
  const pageSize = 1000;
  while (true) {
    const { data, error } = await db
      .from("leads")
      .select("id, ivvlin_lead_id, name, phone, email, primary_project_name, property_interest, property_category, bhk_preference, follow_up_paused, stage, follow_up_step, mode, dnd, cold_locked, last_contact_at, created_at")
      .eq("client_id", sspId)
      .range(page * pageSize, (page + 1) * pageSize - 1);
    if (error || !data || data.length === 0) break;
    allLeads.push(...data);
    if (data.length < pageSize) break;
    page++;
  }

  console.log(`Total Leads fetched from Supabase: ${allLeads.length}`);

  const targets = [];
  let skippedDnd = 0;
  let skippedInvalidPhone = 0;

  for (const l of allLeads) {
    if (l.dnd) {
      skippedDnd++;
      continue;
    }

    let rawPhone = String(l.phone || "").replace(/\D/g, "");
    if (rawPhone.length === 10 && /^[6-9]/.test(rawPhone)) rawPhone = "91" + rawPhone;
    if (rawPhone.length === 12 && rawPhone.startsWith("91") && /^[6-9]/.test(rawPhone.slice(2))) {
      // valid Indian mobile
    } else {
      skippedInvalidPhone++;
      continue;
    }

    const p = (l.primary_project_name || "").toLowerCase();
    const pi = (l.property_interest || "").toLowerCase();
    const cat = (l.property_category || "").toLowerCase();
    const isPaused = !!l.follow_up_paused;

    const isMiracle = p.includes("miracle") || pi.includes("miracle");
    const isOneStreet = p.includes("one street") || p.includes("onestreet") || pi.includes("one street") || pi.includes("onestreet");

    // Target: Miracle leads, One Street leads, or ANY paused leads
    if (!isMiracle && !isOneStreet && !isPaused) {
      continue;
    }

    let templateType = "other_residential";
    let templateName = "ssp_lead_intro_2";
    let headerUrl = null;
    let bodyValues = [];
    let messageSummary = "";

    const rawName = (l.name || "Customer").split(" ")[0].trim() || "Customer";
    const firstName = rawName.replace(/[^a-zA-Z\u0900-\u097F]/g, "").trim() || "Customer";

    if (isOneStreet) {
      templateType = "One Street (Commercial)";
      templateName = "ssp_hot_onestreet_1";
      headerUrl = "https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/onestreet_1.png";
      bodyValues = [
        firstName,
        "Singapore One Street",
        "Showroom / Retail Space",
        "Selected commercial units are currently available for site visits."
      ];
      messageSummary = `Template: ssp_hot_onestreet_1 (Commercial One Street)`;
    } else if (isMiracle) {
      const isCommercial = cat.includes("commercial") || pi.includes("shop") || pi.includes("showroom") || pi.includes("office") || pi.includes("commercial");
      if (isCommercial) {
        templateType = "Miracle (Commercial)";
        templateName = "ssp_hot_miracle_commercial_1";
        headerUrl = "https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/miracle_c1.png";
        bodyValues = [
          firstName,
          "Singapore Miracle",
          "Retail Shop / Showroom Space"
        ];
        messageSummary = `Template: ssp_hot_miracle_commercial_1 (Commercial Miracle)`;
      } else {
        templateType = "Miracle (Residential / Mixed-Use)";
        templateName = "ssp_lead_intro_2";
        headerUrl = null;
        bodyValues = [
          firstName,
          "Singapore Miracle premium mixed-use project hai near Navlakha Square, Indore.",
          "Yeh lo brochure — saari details isme hain: https://drive.google.com/file/d/194EzG_JfnEuXIE_kvYiuv3ZIwR5nc1Bh/view?usp=sharing Aapka approximate budget range kya hai? Main 2/3 BHK options shortlist kar dungi."
        ];
        messageSummary = `Template: ssp_lead_intro_2 (Residential Miracle Brochure)`;
      }
    } else {
      // Paused leads from other projects
      templateType = `Paused Lead (${l.primary_project_name || "General"})`;
      templateName = "ssp_lead_intro_2";
      headerUrl = null;
      let pitch = "Hamare paas premium residential aur plotted projects available hain Indore mein.";
      let brochure = "Yeh lo brochure aur details. Aapka approximate budget range kya hai? Main suitable options shortlist kar dungi.";

      if (p.includes("virasat")) {
        pitch = "The Grand Virasat premium plotted estate hai on AB Bypass Road near Emerald Heights School, Indore.";
        brochure = "Yeh lo brochure: https://drive.google.com/file/d/121pY5WL62w4yphKQXbSDdYYi6Aib1m-U/view?usp=sharing Aapka approximate budget range kya hai? Main 4000/8000 sq ft plot options shortlist kar dungi.";
      } else if (p.includes("riyasat")) {
        pitch = "The Grand Riyasat (Riyasat Mahal) near TCS, Super Corridor Indore par ready-possession plots offer karta hai.";
        brochure = "Yeh lo brochure: https://drive.google.com/file/d/10V0nb7mi9mnvGTpxEMPl3rkB1d-NQzUI/view Aapka approximate budget range kya hai? Main suitable options shortlist kar dungi.";
      } else if (p.includes("marina")) {
        pitch = "Singapore Marina premium 14-storey residential tower hai near Bombay Hospital, Vijay Nagar, Indore.";
        brochure = "Yeh lo brochure: https://drive.google.com/file/d/1ktab6kgQSJqD2nFhlKThlQB6p-j7m5YN/view?usp=sharing Aapka approximate budget range kya hai? Main 3 BHK / 4 BHK options shortlist kar dungi.";
      } else if (p.includes("maharaja")) {
        pitch = "King Estate (Maharaja) luxury residential project hai Indore mein.";
        brochure = "Yeh lo brochure: https://drive.google.com/file/d/1SRzOvboNKWzffp4hXt4gwPgC8s3nYqRJ/view Aapka approximate budget range kya hai? Main options shortlist kar dungi.";
      } else if (p.includes("oracle")) {
        pitch = "Singapore Oracle City prime plotted township hai Rau Bypass, Indore par.";
        brochure = "Yeh lo brochure: https://drive.google.com/file/d/1BqGMkhemKuu92WTGIUao4Fbl4mOhjNvM/view?usp=sharing Aapka approximate budget range kya hai? Main 800/1000/1200 sq ft plot options shortlist kar dungi.";
      }

      bodyValues = [firstName, pitch, brochure];
      messageSummary = `Template: ssp_lead_intro_2 (${l.primary_project_name || "General"} Brochure)`;
    }

    targets.push({
      lead_id: l.id,
      ivvlin_lead_id: l.ivvlin_lead_id,
      name: l.name,
      phone: rawPhone,
      is_paused: isPaused,
      template_type: templateType,
      template_name: templateName,
      header_url: headerUrl,
      body_values: bodyValues,
      summary: messageSummary,
    });
  }

  console.log(`\n=== CAMPAIGN TARGETS ===`);
  console.log(`Total Target Leads: ${targets.length}`);
  console.log(`Skipped DND: ${skippedDnd}`);
  console.log(`Skipped Invalid Phone: ${skippedInvalidPhone}`);

  let successCount = 0;
  let failCount = 0;
  const errors = [];

  const nowIso = new Date().toISOString();

  console.log(`\nShooting campaign to ${targets.length} leads...`);

  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    const res = await sendInteraktTemplate(t.phone, t.template_name, t.body_values, t.header_url);

    if (res.ok) {
      successCount++;
      // Update Lead in Supabase: unpause, step 1, stage contacted
      await db
        .from("leads")
        .update({
          follow_up_paused: false,
          follow_up_step: 1,
          stage: "contacted",
          last_contact_at: nowIso,
          last_agent_response_at: nowIso,
        })
        .eq("id", t.lead_id);

      // Log message in messages table
      await db.from("messages").insert({
        lead_id: t.lead_id,
        channel: "whatsapp",
        sender_type: "bot",
        direction: "outbound",
        message_body: t.summary,
        provider_message_id: res.id,
        is_read: true,
        created_at: nowIso,
      });

      if ((i + 1) % 50 === 0 || i === targets.length - 1) {
        console.log(`[${i + 1}/${targets.length}] Progress: ${successCount} sent successfully, ${failCount} failed.`);
      }
    } else {
      failCount++;
      errors.push({ lead: t.ivvlin_lead_id, phone: t.phone, error: res.error });
      if (failCount <= 5) {
        console.error(`[${i + 1}/${targets.length}] FAILED for ${t.ivvlin_lead_id} (${t.phone}): ${res.error}`);
      }
    }

    await sleep(200); // 200ms pacing = 5 msgs/sec
  }

  console.log("\n" + "=".repeat(60));
  console.log("CAMPAIGN COMPLETE SUMMARY:");
  console.log("=".repeat(60));
  console.log(`Total Targets: ${targets.length}`);
  console.log(`Delivered / Sent: ${successCount}`);
  console.log(`Failed: ${failCount}`);

  if (errors.length > 0) {
    writeFileSync(
      resolve(root, "campaign_errors.json"),
      JSON.stringify(errors, null, 2),
      "utf8"
    );
    console.log(`Wrote ${errors.length} errors to campaign_errors.json`);
  }
}

main().catch(console.error);
