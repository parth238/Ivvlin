import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";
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

const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

async function main() {
  const sspId = env.SSP_CLIENT_ID;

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

  console.log(`Total Leads in Database for Sarthak Singapore Group: ${allLeads.length}`);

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

    // We target: Miracle leads, One Street leads, or ANY paused leads
    if (!isMiracle && !isOneStreet && !isPaused) {
      continue;
    }

    let templateType = "other_residential";
    let templateName = "ssp_lead_intro_2";
    let headerUrl = null;
    let bodyValues = [];

    const firstName = (l.name || "Customer").split(" ")[0].trim() || "Customer";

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
      } else {
        templateType = "Miracle (Residential / Mixed-Use)";
        templateName = "ssp_lead_intro_2";
        headerUrl = null;
        bodyValues = [
          firstName,
          "Singapore Miracle premium mixed-use project hai near Navlakha Square, Indore.",
          "Yeh lo brochure — saari details isme hain: https://drive.google.com/file/d/194EzG_JfnEuXIE_kvYiuv3ZIwR5nc1Bh/view?usp=sharing Aapka approximate budget range kya hai? Main 2/3 BHK options shortlist kar dungi."
        ];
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
    });
  }

  console.log(`\n=== TARGET SUMMARY ===`);
  console.log(`Total Target Leads: ${targets.length}`);
  console.log(`Skipped DND: ${skippedDnd}`);
  console.log(`Skipped Invalid Phone: ${skippedInvalidPhone}`);

  const byType = {};
  for (const t of targets) {
    byType[t.template_type] = (byType[t.template_type] || 0) + 1;
  }
  console.log("\nBreakdown by Template Type:", JSON.stringify(byType, null, 2));

  console.log("\nSample Target Leads (first 5):");
  for (const t of targets.slice(0, 5)) {
    console.log(`  - ${t.ivvlin_lead_id} | ${t.name} | ${t.phone} | Type: ${t.template_type} | Template: ${t.template_name}`);
  }
}

main().catch(console.error);
