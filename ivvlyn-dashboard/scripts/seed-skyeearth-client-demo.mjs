#!/usr/bin/env node
/**
 * Seed SkyeEarth Indore demo tenant, client portal login, project, and realistic CRM leads/conversations/site visits.
 * Uses authentic Vaani Hinglish conversational tone.
 *
 * Usage:
 *   node scripts/seed-skyeearth-client-demo.mjs
 */

import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");

function loadEnvLocal() {
  const p = resolve(root, ".env.local");
  if (!existsSync(p)) return;
  const raw = readFileSync(p, "utf8");
  for (const line of raw.split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i === -1) continue;
    const k = t.slice(0, i).trim();
    let v = t.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    if (!process.env[k]) process.env[k] = v;
  }
}

loadEnvLocal();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = (process.env.SKYE_LOGIN_EMAIL || "skyeearth.demo@ivvlin.com").trim().toLowerCase();
const password = process.env.SKYE_LOGIN_PASSWORD?.trim() || "SkyeEarthDemo@2026!";

if (!url || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function findAuthUser(targetEmail) {
  const { data: listed, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (error) {
    console.error("listUsers error:", error.message);
    return null;
  }
  return (listed?.users ?? []).find((u) => u.email?.toLowerCase() === targetEmail) || null;
}

async function main() {
  console.log("=== Setting up SkyeEarth Indore Demo Tenant (Authentic Vaani Voice) ===");

  // 1. Get or Create Client
  let clientId = null;
  const { data: existingClients, error: lookupErr } = await admin
    .from("clients")
    .select("id, business_name")
    .ilike("business_name", "%Skye%Earth%")
    .limit(1);

  if (lookupErr) {
    console.error("Client lookup error:", lookupErr.message);
    process.exit(1);
  }

  if (existingClients && existingClients.length > 0) {
    clientId = existingClients[0].id;
    console.log(`Found existing SkyeEarth client: ${existingClients[0].business_name} (${clientId})`);
  } else {
    const { data: newClient, error: insertErr } = await admin
      .from("clients")
      .insert({
        business_name: "SkyeEarth Indore",
        agent_name: "Vaani",
        industry: "real_estate",
        city: "Indore",
        state: "Madhya Pradesh",
        status: "active",
        whatsapp_enabled: true,
        email_enabled: true,
        owner_email: email,
        lead_credit_limit: 1000,
        monthly_credit_limit: 2000,
        alert_score_threshold: 70,
        briefing_time: "09:00",
        claude_model: "claude-haiku-4-5-20251001",
        max_tokens: 700,
      })
      .select("id")
      .single();

    if (insertErr || !newClient) {
      console.error("Error creating client:", insertErr?.message);
      process.exit(1);
    }
    clientId = newClient.id;
    console.log(`Created new SkyeEarth client ID: ${clientId}`);
  }

  // 2. Create or Update Auth User & Profile
  const authUser = await findAuthUser(email);
  let userId;

  if (authUser) {
    userId = authUser.id;
    const { error: updErr } = await admin.auth.admin.updateUserById(userId, {
      email,
      password,
      email_confirm: true,
      user_metadata: { tenant: "skyeearth" },
    });
    if (updErr) {
      console.error("updateUser error:", updErr.message);
      process.exit(1);
    }
    console.log(`Updated credentials for existing auth user: ${email}`);
  } else {
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { tenant: "skyeearth" },
    });
    if (createErr || !created?.user) {
      console.error("createUser error:", createErr?.message);
      process.exit(1);
    }
    userId = created.user.id;
    console.log(`Created new auth user: ${email}`);
  }

  // Upsert profile
  const { error: profErr } = await admin.from("profiles").upsert(
    {
      id: userId,
      email,
      role: "client",
      client_id: clientId,
      full_name: "SkyeEarth Indore",
    },
    { onConflict: "id" }
  );

  if (profErr) {
    console.error("profiles upsert error:", profErr.message);
    process.exit(1);
  }
  console.log(`Linked profile ${userId} -> client ${clientId}`);

  // 3. Create or Update Demo Project
  let projectId = null;
  const { data: existingProjects } = await admin
    .from("projects")
    .select("id, name")
    .eq("client_id", clientId)
    .ilike("name", "%skyeearth%")
    .limit(1);

  if (existingProjects && existingProjects.length > 0) {
    projectId = existingProjects[0].id;
    console.log(`Found existing project: ${existingProjects[0].name} (${projectId})`);
  } else {
    const { data: newProj, error: projErr } = await admin
      .from("projects")
      .insert({
        client_id: clientId,
        name: "skyeearth-indore",
        display_name: "SkyeEarth Indore",
        is_active: true,
        is_primary: true,
        min_price_cr: 0.75,
        max_price_cr: 2.50,
        price_range_display: "₹75 Lakhs - ₹2.5 Cr",
        location_text: "Super Corridor / AB Bypass Road, Indore, MP",
        description: "Premium integrated township with 2 & 3 BHK luxury residences and executive villas.",
        configurations: [
          "2 BHK Luxury Apartments",
          "3 BHK Premium Apartments",
          "Residential Plots",
          "Executive Villas",
        ],
        possession_date: "Dec 2026",
        rera_number: "P-IND-DEMO-2026-001",
        brochure_url: "https://ivvlin.com/demo/skyeearth-brochure.pdf",
        map_link: "https://maps.google.com/?q=Indore+Madhya+Pradesh",
        salesperson_name: "Aarav Sharma",
        salesperson_phone: "+919999900000",
        voice_context: "SkyeEarth Indore is a premier residential township offering luxury 2 & 3 BHK apartments and executive plots on Super Corridor, Indore.",
      })
      .select("id")
      .single();

    if (projErr || !newProj) {
      console.error("Error creating project:", projErr?.message);
      process.exit(1);
    }
    projectId = newProj.id;
    console.log(`Created new project ID: ${projectId}`);
  }

  // 4. Seed Synthetic CRM Leads, Conversations & Site Visits
  console.log("Seeding realistic demo leads for SkyeEarth Indore with authentic Vaani style...");

  // Clean old child records and leads
  const { data: existingLeads } = await admin.from("leads").select("id, ivvlin_lead_id").eq("client_id", clientId);
  if (existingLeads && existingLeads.length > 0) {
    const leadUuids = existingLeads.map((l) => l.id);
    const leadIvvlinIds = existingLeads.map((l) => l.ivvlin_lead_id);
    await admin.from("messages").delete().in("lead_id", leadUuids);
    await admin.from("conversations").delete().in("lead_id", leadIvvlinIds);
    await admin.from("site_visits").delete().in("lead_id", leadIvvlinIds);
    await admin.from("leads").delete().eq("client_id", clientId);
  }

  const now = Date.now();
  const DAY = 24 * 60 * 60 * 1000;
  const HOUR = 60 * 60 * 1000;

  const mockLeadsData = [
    {
      code: "L-901121",
      name: "Rajesh Agrawal",
      phone: "+919999900001",
      email: "rajesh.agrawal.demo@example.com",
      score: 92,
      status: "hot",
      stage: "site_visit_booked",
      primary_source: "meta_ads",
      bhk_preference: "3 BHK",
      budget: "₹1.2 Cr - ₹1.5 Cr",
      budget_cr: 1.35,
      property_interest: "3 BHK Premium Apartment",
      size_preference: "1650 sq.ft.",
      purchase_timeline: "1-3 months",
      loan_required: true,
      location_preference: "Super Corridor, Indore",
      ai_summary: "Senior IT Manager at TCS Indore. 3 BHK buyer looking for corner flat with garden view. Site visit confirmed for Saturday 11:30 AM.",
      notes: "Customer is a Senior IT Manager at TCS Indore. Wants higher floor with balcony view.",
      daysAgo: 1.2,
      visitScheduled: {
        daysFromNow: 2,
        feedback: "Excited for visit with wife. Requested floor plan beforehand.",
        status: "booked",
      },
      conversation: [
        { from: "lead", text: "Hi, SkyeEarth Indore ka ad dekha. 3 BHK ka kya pricing chal raha hai?", delayMins: 120 },
        { from: "agent", text: "Namaste Rajesh ji! 🙏\n\nMain Vaani hoon, SkyeEarth Indore se. 😊\n\nHamare 3 BHK luxury residences Super Corridor par start hote hain ₹1.25 Cr se — 1650 sq ft spacious layout, Italian marble flooring, aur panoramic balcony view ke saath. Clubhouse, swimming pool, gym aur 24x7 security — sabkuch ek hi township mein.\n\nYeh lo brochure aur floor plans:\nhttps://ivvlin.com/demo/skyeearth-brochure.pdf\n\nAap family ke saath kab site visit dekhna pasand karenge — Saturday ya Sunday?", delayMins: 119 },
        { from: "lead", text: "Saturday 11:30 AM chalega kya? Wife ke sath aana hai.", delayMins: 85 },
        { from: "agent", text: "Saturday 11:30 AM bilkul perfect hai! 😊\n\nMain aapke liye slot book kar rahi hoon hamare senior project manager Aarav Sharma ke saath.\n\n📍 Location Pin:\nhttps://maps.google.com/?q=SkyeEarth+Indore\n\nAapko entry gate par Aarav ji receive karenge. Milte hain Saturday!", delayMins: 84 },
      ],
    },
    {
      code: "L-902232",
      name: "Dr. Priya Deshmukh",
      phone: "+919999900002",
      email: "priya.deshmukh.demo@example.com",
      score: 88,
      status: "hot",
      stage: "negotiation",
      primary_source: "whatsapp_inbound",
      bhk_preference: "3 BHK",
      budget: "₹1.5 Cr - ₹1.8 Cr",
      budget_cr: 1.65,
      property_interest: "Executive Villa / 3 BHK",
      size_preference: "2100 sq.ft.",
      purchase_timeline: "Immediate (Ready to book)",
      loan_required: false,
      location_preference: "Super Corridor / AB Road",
      ai_summary: "Pediatrician at Bombay Hospital Indore. Loved the sample flat visit. Finalizing token advance and payment milestones for Tower B #402.",
      notes: "Self-funding purchase. Very impressed by the clubhouse and Olympic-size swimming pool.",
      daysAgo: 3.5,
      visitScheduled: {
        daysFromNow: -2,
        feedback: "Loved unit layout and open greenery. Discussing unit #402 token amount.",
        status: "completed",
        lead_rating: "5_star",
      },
      conversation: [
        { from: "lead", text: "Hello Vaani, Sunday ko sample flat dekha tha. Tower B #402 ka payment schedule aur booking advance batao.", delayMins: 300 },
        { from: "agent", text: "Namaste Dr. Priya ji! 😊 So glad you enjoyed the sample flat visit!\n\nTower B #402 (3 BHK Sky Suite, 1850 sq ft) ke liye initial booking token 10% hai, followed by 10% on agreement, aur baaki construction-linked milestones hain.\n\nMain official cost sheet WhatsApp par share kar rahi hoon. Aur haan, is week finalize karne par complimentary clubhouse membership aur 2 covered car parking included hain! 👍", delayMins: 298 },
        { from: "lead", text: "Great, loan desk se tie-up hai na?", delayMins: 150 },
        { from: "agent", text: "Bilkul! HDFC, SBI aur ICICI Bank approved project hai with 8.4% special interest rate. Hamare on-site banking advisor sab paper formalities handle kar lenge.", delayMins: 148 },
      ],
    },
    {
      code: "L-903343",
      name: "Amitabh Verma",
      phone: "+919999900003",
      email: "amitabh.verma.demo@example.com",
      score: 85,
      status: "hot",
      stage: "site_visit_completed",
      primary_source: "website",
      bhk_preference: "2 BHK",
      budget: "₹75 Lakhs - ₹90 Lakhs",
      budget_cr: 0.85,
      property_interest: "2 BHK Luxury Apartment",
      size_preference: "1150 sq.ft.",
      purchase_timeline: "1-2 months",
      loan_required: true,
      location_preference: "Super Corridor, Indore",
      ai_summary: "First-time home buyer working at IT Park. Visited yesterday with family. Pre-approved HDFC home loan.",
      notes: "Pre-approved loan with HDFC. Decision pending discussion with parents.",
      daysAgo: 2.1,
      visitScheduled: {
        daysFromNow: -1,
        feedback: "Positive response on construction quality. Needs loan disbursement breakdown.",
        status: "completed",
        lead_rating: "4_star",
      },
      conversation: [
        { from: "lead", text: "Hello, 2 BHK under 85 Lakhs mil jayega kya? TCS campus ke pass chahiye.", delayMins: 180 },
        { from: "agent", text: "Hi Amitabh ji! 😊\n\nYes, SkyeEarth Super Corridor par hi hai — TCS aur Infosys campus se bas 5 minute ki drive!\n\nHamare 2 BHK Smart Luxury apartments ₹78 se ₹86 Lakhs ke range mein hain with modular kitchen fittings aur EV charging slot.\n\nSample flat ready hai dekhne ke liye. Aap kal evening 5 baje aana chahenge ya weekend par?", delayMins: 179 },
        { from: "lead", text: "Visited yesterday with parents. Sample flat bohot accha laga! Loan options kya hain?", delayMins: 40 },
        { from: "agent", text: "Bohot badhiya! 😊 SBI, HDFC, aur Axis Bank se zero processing fee par pre-approved loan available hai. Hamara loan desk team aaj hi aapko call karke sanction letter prepare karwa dega.", delayMins: 38 },
      ],
    },
    {
      code: "L-904454",
      name: "Sneha Joshi",
      phone: "+919999900004",
      email: "sneha.joshi.demo@example.com",
      score: 79,
      status: "warm",
      stage: "site_visit_booked",
      primary_source: "meta_ads",
      bhk_preference: "Residential Plot",
      budget: "₹90 Lakhs - ₹1.2 Cr",
      budget_cr: 1.05,
      property_interest: "Residential Plots (1500 sq.ft)",
      size_preference: "1500 sq.ft Plot",
      purchase_timeline: "Immediate",
      loan_required: false,
      location_preference: "Super Corridor, Indore",
      ai_summary: "Looking for East-facing residential plot for independent duplex construction. Verified Vastu and boundary security.",
      notes: "Inquired specifically about Vastu compliance and boundary wall security.",
      daysAgo: 4.0,
      visitScheduled: {
        daysFromNow: 1,
        feedback: "Visit confirmed for tomorrow afternoon 3:00 PM.",
        status: "confirmed",
      },
      conversation: [
        { from: "lead", text: "SkyeEarth mein East-facing residential plots available hain kya villa banane ke liye?", delayMins: 240 },
        { from: "agent", text: "Namaste Sneha ji! 🙏\n\nHaan, Phase 1 mein select 1500 sq ft aur 2000 sq ft East & North-facing RERA approved plots available hain. Fully gated township with underground cabling aur 24x7 CCTV.\n\nYeh lo master layout map:\nhttps://ivvlin.com/demo/skyeearth-layout.pdf\n\nKya main plot number 14 & 15 ki live video walkthrough share karoon?", delayMins: 238 },
        { from: "lead", text: "Haan video bhej do aur Saturday 3 PM site dekhne aayenge.", delayMins: 60 },
        { from: "agent", text: "Done! 🎥 Video walkthrough bhej diya hai aur Saturday 3:00 PM ki site inspection book ho gayi hai. Entry gate par layout map ke saath team available rahegi.", delayMins: 58 },
      ],
    },
    {
      code: "L-905565",
      name: "Vikramaditya Solanki",
      phone: "+919999900005",
      email: "v.solanki.demo@example.com",
      score: 94,
      status: "hot",
      stage: "negotiation",
      primary_source: "referral",
      bhk_preference: "Executive Villa",
      budget: "₹2.2 Cr - ₹2.6 Cr",
      budget_cr: 2.40,
      property_interest: "4 BHK Executive Villa",
      size_preference: "3200 sq.ft.",
      purchase_timeline: "Immediate",
      loan_required: false,
      location_preference: "SkyeEarth Township",
      ai_summary: "Local business owner. Booked Villa #12 with 10% token advance. Agreement execution scheduled for next week.",
      notes: "Referred by existing buyer. Agreement execution scheduled for next Monday.",
      daysAgo: 7.0,
      visitScheduled: {
        daysFromNow: -5,
        feedback: "Excellent experience. Token advance submitted.",
        status: "completed",
        lead_rating: "5_star",
      },
      conversation: [
        { from: "lead", text: "Hi Vaani, Villa 12 ke liye token advance transfer kar diya hai RTGS se.", delayMins: 500 },
        { from: "agent", text: "Heartiest congratulations Solanki ji! 💐\n\nVilla 12 ka booking token confirm ho gaya hai. SkyeEarth family mein aapka swagat hai!\n\nOfficial receipt aur agreement draft aapke email par bhej diya gaya hai. Welcome home! 🎉", delayMins: 495 },
      ],
    },
    {
      code: "L-906676",
      name: "Rohit Tiwari",
      phone: "+919999900006",
      email: "rohit.tiwari.demo@example.com",
      score: 72,
      status: "warm",
      stage: "follow_up",
      next_follow_up_days: 2,
      primary_source: "meta_ads",
      bhk_preference: "2 BHK",
      budget: "₹70 Lakhs - ₹80 Lakhs",
      budget_cr: 0.75,
      property_interest: "2 BHK Smart Residence",
      size_preference: "1100 sq.ft.",
      purchase_timeline: "3-6 months",
      loan_required: true,
      location_preference: "Indore Bypass",
      ai_summary: "Inquired via Facebook Ad. Shared brochure and price overview. Follow-up scheduled for 2 days from now.",
      notes: "Comparing with properties near Vijay Nagar.",
      daysAgo: 1.8,
      conversation: [
        { from: "agent", text: "Hello Rohit ji! 😊\n\nMain Vaani hoon SkyeEarth Indore se. Aap 2 BHK dekh rahe hain ya 3 BHK option prefer karenge?", delayMins: 100 },
        { from: "lead", text: "2 BHK dekh raha hoon 80 Lakhs tak. Possession kab tak milega?", delayMins: 60 },
        { from: "agent", text: "Hamare 2 BHK flats ₹75–80 Lakhs ke budget mein aate hain aur possession Dec 2026 se start ho raha hai. Main brochure forward kar rahi hoon!", delayMins: 58 },
      ],
    },
    {
      code: "L-907787",
      name: "Ananya Jain",
      phone: "+919999900007",
      email: "ananya.jain.demo@example.com",
      score: 82,
      status: "hot",
      stage: "site_visit_booked",
      primary_source: "google_search",
      bhk_preference: "3 BHK",
      budget: "₹1.3 Cr",
      budget_cr: 1.30,
      property_interest: "3 BHK Sky Apartment",
      size_preference: "1700 sq.ft.",
      purchase_timeline: "1-2 months",
      loan_required: true,
      location_preference: "Super Corridor",
      ai_summary: "Fintech professional. Inquired about co-working hub and EV charging. Site visit booked for Sunday 2 PM.",
      notes: "Likes the township's dedicated co-working lounge.",
      daysAgo: 2.8,
      visitScheduled: {
        daysFromNow: 3,
        feedback: "Scheduled for Sunday 2:00 PM.",
        status: "booked",
      },
      conversation: [
        { from: "lead", text: "Hi, SkyeEarth township mein co-working space aur EV charging points hain kya?", delayMins: 150 },
        { from: "agent", text: "Namaste Ananya ji! 😊\n\nHaan bilkul, hamare central clubhouse mein high-speed fiber enabled co-working lounge hai, aur har parking slot par dedicated EV charging provision hai.\n\nSunday 2:00 PM par visit schedule kar dein aapke liye?", delayMins: 148 },
        { from: "lead", text: "Haan please, Sunday 2 PM book kar do.", delayMins: 50 },
        { from: "agent", text: "Confirmed! Sunday 2:00 PM slot locked hai. Looking forward to hosting you! ✨", delayMins: 48 },
      ],
    },
    {
      code: "L-908898",
      name: "Karan Patel",
      phone: "+919999900008",
      email: "karan.patel.demo@example.com",
      score: 65,
      status: "new",
      stage: "new",
      primary_source: "meta_ads",
      bhk_preference: "2 BHK / 3 BHK",
      budget: "₹80 Lakhs - ₹1 Cr",
      budget_cr: 0.90,
      property_interest: "Apartment",
      size_preference: "1300 sq.ft.",
      purchase_timeline: "6+ months",
      loan_required: true,
      location_preference: "Indore",
      ai_summary: "Fresh inbound inquiry from Instagram Ad. Automated brochure sent via WhatsApp.",
      notes: "Will review project details over the weekend.",
      daysAgo: 0.2,
      conversation: [
        { from: "lead", text: "Brochure aur rate card bhejo please.", delayMins: 45 },
        { from: "agent", text: "Namaste Karan ji! 🙏\n\nYeh lo SkyeEarth Indore ka master brochure aur configuration details:\nhttps://ivvlin.com/demo/skyeearth-brochure.pdf\n\nKoi bhi query ho toh bas batayein!", delayMins: 44 },
      ],
    },
    {
      code: "L-909909",
      name: "Meenakshi Dubey",
      phone: "+919999900009",
      email: "meenakshi.d.demo@example.com",
      score: 76,
      status: "warm",
      stage: "contacted",
      primary_source: "whatsapp_inbound",
      bhk_preference: "2 BHK",
      budget: "₹75 Lakhs - ₹85 Lakhs",
      budget_cr: 0.80,
      property_interest: "2 BHK Garden View",
      size_preference: "1200 sq.ft.",
      purchase_timeline: "2-4 months",
      loan_required: true,
      location_preference: "Super Corridor",
      ai_summary: "Vice Principal at Indore School. Safety conscious buyer inquiring about bus pickup bays and security.",
      notes: "Very safety conscious. Interested in ground floor or 1st floor unit.",
      daysAgo: 5.2,
      conversation: [
        { from: "lead", text: "School bus pickup ke liye township ke andar covered shelter hai kya?", delayMins: 200 },
        { from: "agent", text: "Namaste Meenakshi ji! 😊\n\nHaan, main security gate ke andar covered school bus waiting bay banaya gaya hai with CCTV monitoring aur security guard, taaki bache bilkul safe rahein.", delayMins: 198 },
      ],
    },
    {
      code: "L-910010",
      name: "Vikas Singhal",
      phone: "+919999900010",
      email: "vikas.singhal.demo@example.com",
      score: 87,
      status: "hot",
      stage: "negotiation",
      primary_source: "website",
      bhk_preference: "3 BHK",
      budget: "₹1.4 Cr - ₹1.6 Cr",
      budget_cr: 1.50,
      property_interest: "3 BHK Premium Penthouse",
      size_preference: "2200 sq.ft.",
      purchase_timeline: "Immediate",
      loan_required: false,
      location_preference: "Super Corridor, Indore",
      ai_summary: "Industrialist seeking top-floor penthouse with private terrace garden.",
      notes: "Ready with immediate cheque payment upon final unit selection.",
      daysAgo: 6.1,
      visitScheduled: {
        daysFromNow: -3,
        feedback: "Inspected penthouse unit. Negotiating customized terrace landscaping.",
        status: "completed",
        lead_rating: "5_star",
      },
      conversation: [
        { from: "lead", text: "Penthouse terrace par private pergola aur vertical garden lagane ki permission hai kya?", delayMins: 360 },
        { from: "agent", text: "Namaste Vikas ji! 😊\n\nHaan, penthouse private terrace par customized landscaping aur pergola allow kiya gaya hai as per our structural guidelines. Aarav ji ne layout approval email par bhej diya hai.", delayMins: 355 },
      ],
    },
    {
      code: "L-911121",
      name: "Pooja Bhatt",
      phone: "+919999900011",
      email: "pooja.bhatt.demo@example.com",
      score: 68,
      status: "warm",
      stage: "follow_up",
      next_follow_up_days: 1,
      primary_source: "meta_ads",
      bhk_preference: "2 BHK",
      budget: "₹70 Lakhs - ₹80 Lakhs",
      budget_cr: 0.78,
      property_interest: "2 BHK",
      size_preference: "1100 sq.ft.",
      purchase_timeline: "3-6 months",
      loan_required: true,
      location_preference: "Indore",
      ai_summary: "Lead captured from Facebook video ad. Prefers communication in Hindi. Follow-up scheduled for tomorrow.",
      notes: "Follow up tomorrow morning.",
      daysAgo: 3.1,
      conversation: [
        { from: "lead", text: "Kya 2 BHK flats ke sample flat ready hai?", delayMins: 90 },
        { from: "agent", text: "Namaste Pooja ji! 🙏\n\nHaan, SkyeEarth Indore mein fully furnished 2 BHK sample flat ready hai. Aap jab chahein family ke saath visit kar sakte hain. Main address pin bhej doon?", delayMins: 89 },
      ],
    },
    {
      code: "L-913343",
      name: "Divya Saxena",
      phone: "+919999900013",
      email: "divya.saxena.demo@example.com",
      score: 78,
      status: "warm",
      stage: "site_visit_booked",
      primary_source: "google_search",
      bhk_preference: "3 BHK",
      budget: "₹1.2 Cr - ₹1.4 Cr",
      budget_cr: 1.30,
      property_interest: "3 BHK Luxury Residence",
      size_preference: "1600 sq.ft.",
      purchase_timeline: "1-3 months",
      loan_required: true,
      location_preference: "Super Corridor",
      ai_summary: "NRI investor returning to Indore. Rescheduled visit to next week after flight adjustment.",
      notes: "Rescheduled site visit upon arrival in Indore.",
      daysAgo: 2.2,
      visitScheduled: {
        daysFromNow: 4,
        feedback: "Rescheduled from Tuesday to Friday due to travel delay.",
        status: "confirmed",
        reschedule_count: 1,
        rescheduled_at: new Date(now - 1 * DAY).toISOString(),
      },
      conversation: [
        { from: "lead", text: "Hello Vaani, main Dubai se Friday ko Indore aa rahi hoon. Video tour pehle dekh sakti hoon kya?", delayMins: 220 },
        { from: "agent", text: "Namaste Divya ji! 😊\n\nBilkul, main WhatsApp video walkthrough ka link share kar rahi hoon. Aur Friday ke liye aapka physical site visit slot bhi reserve kar liya hai. Safe travels! ✈️", delayMins: 218 },
      ],
    },
    {
      code: "L-914454",
      name: "Rakesh Joshi",
      phone: "+919999900014",
      email: "rakesh.joshi.demo@example.com",
      score: 52,
      status: "cold",
      stage: "contacted",
      primary_source: "meta_ads",
      bhk_preference: "2 BHK",
      budget: "₹75 Lakhs",
      budget_cr: 0.75,
      property_interest: "2 BHK",
      size_preference: "1150 sq.ft.",
      purchase_timeline: "6 months",
      loan_required: true,
      location_preference: "Indore",
      ai_summary: "Comparing SkyeEarth with properties in Rau and Nipania. Not in immediate buying mode.",
      notes: "Re-engage next month.",
      daysAgo: 8.0,
      conversation: [
        { from: "lead", text: "Maintenance charges kitna hoga per sq ft?", delayMins: 180 },
        { from: "agent", text: "Namaste Rakesh ji! Approx ₹2.50 per sq ft monthly maintenance estimate hai, jisme 24x7 security, power backup aur clubhouse maintenance included hai.", delayMins: 178 },
      ],
    },
    {
      code: "L-917787",
      name: "Deepak Choudhary",
      phone: "+919999900017",
      email: "deepak.choudhary.demo@example.com",
      score: 35,
      status: "lost",
      stage: "contacted",
      primary_source: "meta_ads",
      bhk_preference: "1 BHK / Commercial",
      budget: "₹30 Lakhs",
      budget_cr: 0.30,
      property_interest: "1 BHK",
      size_preference: "600 sq.ft.",
      purchase_timeline: "Not immediate",
      loan_required: true,
      location_preference: "Anywhere Indore",
      ai_summary: "Budget is outside SkyeEarth product segment (minimum ₹75 Lakhs). Lead gracefully tagged as budget mismatch.",
      notes: "Informed regarding starting prices politely.",
      daysAgo: 10.0,
      conversation: [
        { from: "lead", text: "Kya 1 BHK flat 25-30 lakhs mein mil jayega?", delayMins: 300 },
        { from: "agent", text: "Namaste Deepak ji! 🙏 SkyeEarth Indore mein abhi 2 & 3 BHK luxury residences ₹75 Lakhs se shuru hote hain. Agar future mein compact studio units aate hain toh hum aapko zaroor update karenge!", delayMins: 298 },
      ],
    },
    {
      code: "L-919909",
      name: "Suresh Chandra Mishra",
      phone: "+919999900019",
      email: "suresh.mishra.demo@example.com",
      score: 60,
      status: "cold",
      stage: "contacted",
      primary_source: "meta_ads",
      bhk_preference: "2 BHK",
      budget: "₹75 Lakhs",
      budget_cr: 0.75,
      property_interest: "2 BHK Apartment",
      size_preference: "1100 sq.ft.",
      purchase_timeline: "6-12 months",
      loan_required: true,
      location_preference: "Indore",
      ai_summary: "Retired government official. Site visit cancelled due to personal family emergency.",
      notes: "Lead cancelled site visit. Will reach back in a few months.",
      daysAgo: 6.0,
      visitScheduled: {
        daysFromNow: -2,
        feedback: "Customer cancelled due to family emergency.",
        status: "cancelled",
      },
      conversation: [
        { from: "lead", text: "Ghar mein emergency ki wajah se kal ki visit cancel karni padegi.", delayMins: 120 },
        { from: "agent", text: "Namaste Suresh ji, koi baat nahi. Humne aapka visit update kar diya hai. Jab bhi aap convenient feel karein, hume batayein. Wishing your family good health! 🙏", delayMins: 118 },
      ],
    },
  ];

  let insertedCount = 0;
  for (let idx = 0; idx < mockLeadsData.length; idx++) {
    const item = mockLeadsData[idx];
    const createdTimestamp = new Date(now - item.daysAgo * DAY).toISOString();
    const lastContactTimestamp = new Date(now - (item.daysAgo * DAY - 2 * HOUR)).toISOString();
    const ivvlinId = item.code;
    const nextFollowUpTimestamp = item.next_follow_up_days
      ? new Date(now + item.next_follow_up_days * DAY).toISOString()
      : null;

    const { data: leadRow, error: leadErr } = await admin
      .from("leads")
      .insert({
        client_id: clientId,
        ivvlin_lead_id: ivvlinId,
        name: item.name,
        phone: item.phone,
        email: item.email,
        score: item.score,
        status: item.status,
        stage: item.stage,
        primary_source: item.primary_source,
        sources: [item.primary_source],
        channel: item.primary_source.includes("whatsapp") ? "whatsapp" : "meta",
        preferred_channel: "whatsapp",
        preferred_lang: "hi",
        bhk_preference: item.bhk_preference,
        budget: item.budget,
        budget_cr: item.budget_cr,
        property_interest: item.property_interest,
        size_preference: item.size_preference,
        purchase_timeline: item.purchase_timeline,
        loan_required: item.loan_required,
        location_preference: item.location_preference,
        primary_project_id: projectId,
        primary_project_name: "SkyeEarth Indore",
        ad_project: "SkyeEarth Indore",
        vaani_managed: true,
        mode: "ai",
        assigned_to: "Aarav Sharma",
        assigned_phone: "+919999900000",
        ai_summary: item.ai_summary,
        ai_summary_updated_at: lastContactTimestamp,
        notes: item.notes,
        created_at: createdTimestamp,
        updated_at: lastContactTimestamp,
        last_contact_at: lastContactTimestamp,
        last_reply_at: lastContactTimestamp,
        last_customer_message_at: lastContactTimestamp,
        last_agent_response_at: lastContactTimestamp,
        next_follow_up: nextFollowUpTimestamp,
        inbox_status: item.stage === "negotiation" || item.status === "lost" ? "resolved" : "open",
      })
      .select("id")
      .single();

    if (leadErr || !leadRow) {
      console.error(`Error inserting lead ${item.name}:`, leadErr?.message);
      continue;
    }

    const leadDbId = leadRow.id;
    insertedCount++;

    // Seed conversation & messages in authentic Vaani Hinglish voice
    if (item.conversation && item.conversation.length > 0) {
      const convStartTime = new Date(now - item.daysAgo * DAY);

      for (let mIdx = 0; mIdx < item.conversation.length; mIdx++) {
        const msg = item.conversation[mIdx];
        const msgTime = new Date(convStartTime.getTime() + (mIdx * 3 + 1) * 60 * 1000).toISOString();
        const isLead = msg.from === "lead";

        // Insert into messages table (linked by leadDbId)
        await admin.from("messages").insert({
          lead_id: leadDbId,
          channel: "whatsapp",
          sender_type: isLead ? "lead" : "vaani_ai",
          message_body: msg.text,
          direction: isLead ? "inbound" : "outbound",
          is_read: true,
          created_at: msgTime,
        });

        // Insert into conversations table (linked by ivvlinId)
        await admin.from("conversations").insert({
          lead_id: ivvlinId,
          client_id: clientId,
          channel: "whatsapp",
          direction: isLead ? "inbound" : "outbound",
          sender: isLead ? "lead" : "agent",
          content: msg.text,
          timestamp: msgTime,
          conversation_status: "active",
          contact_phone: item.phone,
        });
      }
    }

    // Seed Site Visit if applicable
    if (item.visitScheduled) {
      const scheduledTime = new Date(now + item.visitScheduled.daysFromNow * DAY).toISOString();
      await admin.from("site_visits").insert({
        client_id: clientId,
        lead_id: ivvlinId,
        project_id: projectId,
        project_name: "SkyeEarth Indore",
        assigned_to: "Aarav Sharma",
        salesperson_phone: "+919999900000",
        scheduled_at: scheduledTime,
        status: item.visitScheduled.status,
        feedback: item.visitScheduled.feedback,
        lead_rating: item.visitScheduled.lead_rating || null,
        reschedule_count: item.visitScheduled.reschedule_count || 0,
        rescheduled_at: item.visitScheduled.rescheduled_at || null,
        created_at: createdTimestamp,
        updated_at: lastContactTimestamp,
      });
    }
  }

  console.log(`Successfully seeded ${insertedCount} synthetic leads in authentic Vaani style for SkyeEarth Indore!`);
  console.log("--------------------------------------------------");
  console.log("Portal Login Details:");
  console.log("URL:         /login/skyeearth  (or /login)");
  console.log(`Email:       ${email}`);
  console.log(`Password:    ${password}`);
  console.log(`Client ID:   ${clientId}`);
  console.log(`Project ID:  ${projectId}`);
  console.log("--------------------------------------------------");
}

main().catch((err) => {
  console.error("Unhandled error:", err);
  process.exit(1);
});
