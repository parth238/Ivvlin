# SSP Vaani — Meta WhatsApp Templates (copy-paste)

Create every template in **Meta Business Manager → WhatsApp Manager → Message templates**, then sync to **Interakt** (see Part E).

- **Language:** English (`en`) — must match `INTERAKT_TEMPLATE_LANG` / `SSP_WA_TEMPLATE_LANG` exactly
- **Names:** lowercase, underscores — must match **exactly**
- **Meta instant lead form:** **must** use templates `ssp_lead_intro_1` + `ssp_lead_intro_2` (lead has never messaged — session text will fail).
- **Go-live test:** `INTERAKT_LIVE_TEMPLATE_TEST=1 INTERAKT_TEST_PHONE=919999000001 python3 scripts/test-all-interakt-templates.py` (uses test phone only, never real leads).
- **CTWA / inbound WhatsApp:** welcome uses **session text**; templates not required while 24h window is open.
- **Salesperson alerts:** always **template** (salespeople rarely have an open 24h window).
- **Follow-ups:** the five legacy follow-up templates are retired; do not create or use them.

---

## Checklist (create all 17)

| # | Template name | Recipient | When Vaani sends it |
|---|---------------|-----------|---------------------|
| 1 | `ssp_lead_intro_1` | Lead | Welcome — message 1 (brand + video) — Meta lead form only |
| 2 | `ssp_lead_intro_2` | Lead | Welcome — message 2 (property + brochure) |
| 3 | `ssp_site_visit_booked` | **Lead** | Existing booking confirmation |
| 4 | `ssp_visit_confirmed_1` | Lead | Immediately after booking |
| 5 | `ssp_visit_confirmed_2` | Lead | 24 hours before visit |
| 6 | `ssp_visit_confirmed_3` | Lead | 2–3 hours before visit |
| 7 | `ssp_visit_confirmed_4` | Lead | 30–45 minutes before visit |
| 8 | `ssp_visit_confirmed_5` | Lead | At the scheduled visit time |
| 9 | `ssp_sales_new_lead_9a` | **Salesperson** | New lead captured |
| 10 | `ssp_sales_lead_hot` | **Salesperson** | Lead becomes **hot** (score ≥ 70) |
| 11 | `ssp_sales_lead_handoff` | **Salesperson** | Vaani tells lead she will inform/forward to team |
| 12 | `_ssp_sales_site_visit_booked` | **Salesperson** | Lead books a site visit |
| 13 | `ssp_sales_visit_reminder_24h` | **Salesperson** | 24 hours before site visit |
| 14 | `ssp_sales_visit_reminder_2h` | **Salesperson** | ~2 hours before site visit |
| 15 | `ssp_sales_location_request` | **Salesperson** | Lead asks for location/map |
| 16 | `ssp_campaign_project_visit_image` | Lead | Project-specific visual re-engagement campaign; **not** welcome/initial messaging |
| 17 | *(reuse)* | — | All names must match **exactly** in Meta + Interakt + n8n env |

**n8n env vars (defaults):**

```
SSP_WA_TPL_LEAD_INTRO=ssp_lead_intro_1
SSP_WA_TPL_LEAD_WELCOME=ssp_lead_intro_2
SSP_WA_TPL_SITE_VISIT_BOOKED=ssp_site_visit_booked
SSP_WA_TPL_VISIT_CONFIRMED_1=ssp_visit_confirmed_1
SSP_WA_TPL_VISIT_CONFIRMED_2=ssp_visit_confirmed_2
SSP_WA_TPL_VISIT_CONFIRMED_3=ssp_visit_confirmed_3
SSP_WA_TPL_VISIT_CONFIRMED_4=ssp_visit_confirmed_4
SSP_WA_TPL_VISIT_CONFIRMED_5=ssp_visit_confirmed_5
SSP_WA_TPL_SALES_NEW_LEAD=ssp_sales_new_lead_9a
SSP_WA_TPL_SALES_LEAD_HOT=ssp_sales_lead_hot
SSP_WA_TPL_SALES_HANDOFF=ssp_sales_lead_handoff
SSP_WA_TPL_SALES_SITE_VISIT_BOOKED=_ssp_sales_site_visit_booked
SSP_WA_TPL_SALES_VISIT_24H=ssp_sales_visit_reminder_24h
SSP_WA_TPL_SALES_VISIT_2H=ssp_sales_visit_reminder_2h
SSP_WA_TPL_SALES_LOCATION=ssp_sales_location_request
SSP_WA_TEMPLATE_LANG=en
INTERAKT_TEMPLATE_LANG=en
```

---

# Project follow-up template inventory

Every detailed template body is included later in this file. This index makes the supplied sequences and gaps visible before Interakt/n8n setup. A missing entry means its copy has not been supplied here and must not be invented or sent.

## Jump to project copy

- [Miracle commercial](#project-miracle-commercial) · [Miracle residential](#project-miracle-residential)
- [One Street commercial](#project-one-street)
- [Oracle City plots](#project-oracle)
- [Grand Virasat premium plots](#project-virasat)
- [Maharaja plots](#project-maharaja)
- [Luxuria residential plots](#project-luxuria)
- [Marina commercial and residential](#project-marina)

| Project / track | Supplied | Missing / confirmation needed |
|---|---:|---|
| One Street — commercial | 10 | — |
| Miracle — commercial | 10 | — |
| Miracle — residential | 10 | — |
| Marina — commercial | 10 | — |
| Marina — residential | 10 | — |
| Luxuria — residential plots | 10 | — |
| Oracle City — plots | 11 | Confirm which 10 to use; entry 2 has a different name |
| The Grand Virasat — premium plots | 9 | One template needed |
| Maharaja — plots | 9 | One template needed |
| Riyasat Mahal — plots | 0 | All 10 template bodies/names needed |

| Project / track | Template names currently in this document |
|---|---|
| One Street — commercial | `ssp_hot_onestreet_1` · `ssp_hot_onestreet_2` · `ssp_hot_onestreet_3` · `ssp_hot_onestreet_4` · `ssp_hot_onestreet_5` · `ssp_hot_onestreet_6` · `ssp_hot_onestreet_7` · `ssp_hot_onestreet_8` · `ssp_hot_onestreet_9` · `ssp_hot_onestreet_10` |
| Miracle — commercial | `ssp_hot_miracle_commercial_1` · `ssp_hot_miracle_commercial_2` · `ssp_hot_miracle_commercial_3` · `ssp_hot_miracle_commercial_4` · `ssp_hot_miracle_commercial_5` · `ssp_hot_miracle_commercial_6` · `ssp_hot_miracle_commercial_7` · `ssp_hot_miracle_commercial_8` · `ssp_hot_miracle_commercial_9` · `ssp_hot_miracle_commercial_10` |
| Miracle — residential | `ssp_hot_miracle_residential_1` · `ssp_hot_miracle_residential_2` · `ssp_hot_miracle_residential_3` · `ssp_hot_miracle_residential_4` · `ssp_hot_miracle_residential_5` · `ssp_hot_miracle_residential_6` · `ssp_hot_miracle_residential_7` · `ssp_hot_miracle_residential_8` · `ssp_hot_miracle_residential_9` · `ssp_hot_miracle_residential_10` |
| Marina — commercial | `ssp_hot_marina_commercial_1` · `ssp_hot_marina_commercial_2` · `ssp_hot_marina_commercial_3` · `ssp_hot_marina_commercial_4` · `ssp_hot_marina_commercial_5` · `ssp_hot_marina_commercial_6` · `ssp_hot_marina_commercial_7` · `ssp_hot_marina_commercial_8` · `ssp_hot_marina_commercial_9` · `ssp_hot_marina_commercial_10` |
| Marina — residential | `ssp_hot_marina_residential_1` · `ssp_hot_marina_residential_2` · `ssp_hot_marina_residential_3` · `ssp_hot_marina_residential_4` · `ssp_hot_marina_residential_5` · `ssp_hot_marina_residential_6` · `ssp_hot_marina_residential_7` · `ssp_hot_marina_residential_8` · `ssp_hot_marina_residential_9` · `ssp_hot_marina_residential_10` |
| Oracle City — plots | `ssp_hot_oracle_plot_1` · `ssp_oracle_hot_1` · `ssp_hot_oracle_plot_3` · `ssp_hot_oracle_plot_4` · `ssp_hot_oracle_plot_5` · `ssp_hot_oracle_plot_6` · `ssp_hot_oracle_plot_7` · `ssp_hot_oracle_plot_8` · `ssp_hot_oracle_plot_9` · `ssp_hot_oracle_plot_10` · `ssp_hot_oracle_plot_11` |
| The Grand Virasat — premium plots | `ssp_hot_virasat_plot_1` · `ssp_hot_virasat_plot_2` · `ssp_hot_virasat_plot_3` · `ssp_hot_virasat_plot_4` · `ssp_hot_virasat_plot_5` · `ssp_hot_virasat_plot_6` · `ssp_hot_virasat_plot_7` · `ssp_hot_virasat_plot_8` · `ssp_hot_virasat_plot_9` |
| Maharaja — plots | `ssp_hot_maharaja_plot_1` · `ssp_hot_maharaja_plot_2` · `ssp_hot_maharaja_plot_3` · `ssp_hot_maharaja_plot_4` · `ssp_hot_maharaja_plot_5` · `ssp_hot_maharaja_plot_6` · `ssp_hot_maharaja_plot_7` · `ssp_hot_maharaja_plot_8` · `ssp_hot_maharaja_plot_10` |
| Luxuria — residential plots | `ssp_hot_luxuria_plot_1` · `ssp_hot_luxuria_plot_2` · `ssp_hot_luxuria_plot_3` · `ssp_hot_luxuria_plot_4` · `ssp_hot_luxuria_plot_5` · `ssp_hot_luxuria_plot_6` · `ssp_hot_luxuria_plot_7` · `ssp_hot_luxuria_plot_8` · `ssp_hot_luxuria_plot_9` · `ssp_hot_luxuria_plot_10` |
| Riyasat Mahal — plots | **No hot-lead templates supplied in this document** |

---
# MIRACLE — HOT LEADS: COMMERCIAL (10 templates)

Use this sequence for engaged commercial leads who have gone quiet. The numbering is independent of the residential hot-lead sequence.

| # | Template name |
|---|---------------|
| 1 | `ssp_hot_miracle_commercial_1` |
| 2 | `ssp_hot_miracle_commercial_2` |
| 3 | `ssp_hot_miracle_commercial_3` |
| 4 | `ssp_hot_miracle_commercial_4` |
| 5 | `ssp_hot_miracle_commercial_5` |
| 6 | `ssp_hot_miracle_commercial_6` |
| 7 | `ssp_hot_miracle_commercial_7` |
| 8 | `ssp_hot_miracle_commercial_8` |
| 9 | `ssp_hot_miracle_commercial_9` |
| 10 | `ssp_hot_miracle_commercial_10` |

## 1. `ssp_hot_miracle_commercial_1`

| Field | Value |
|-------|-------|
| **Category** | Marketing / Utility (personalized follow-up) |
| **When** | Sent to a hot lead (already engaged, asked real questions) who's gone quiet, when location hasn't yet been the focus of the conversation |
| **Recipient** | Lead |
| **Variables** | `{{1}}` = First Name · `{{2}}` = Project Name · `{{3}}` = What They Asked About |

### COPY → Meta template body

Hi {{1}}, ek cheez jo shayad detail mein nahi bataayi — {{2}} ki location khud ek reason hai decide karne ke liye.

📍 Indira Gandhi Square pe seedha frontage — Navlakha ka sabse busy aur connected junction.
🏫 5 minute mein school, college, mall — ILVA School, Holkar Science College, Sapna Sangeeta Mall, sab paas.
🚦 AB Road aur Navlakha Road dono se direct access — bina traffic mein fase, kahin bhi nikal jaayenge.

Aisi location baar baar nahi milti — aur {{3}} ke saath yehi hai.
Ek baar dekh lijiye, samajh aa jaayega.
Ek baar visit kijiye… location khud baaki kahani bata degi.
Kya main aapke liye slot reserve kar doon?

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `Book a Visit` |
| Quick Reply | `Reschedule Call` |

### COPY → Meta sample values

**{{1}}** `Harshit` · **{{2}}** `Singapore Miracle` · **{{3}}** `2 BHK jo aapko pasand aaya tha`

---

## 2. `ssp_hot_miracle_commercial_2`

| Field | Value |
|-------|-------|
| **Category** | Marketing |
| **When** | Sent to a hot lead who enquired about an office space but hasn't booked a site visit |
| **Recipient** | Lead |
| **Variables** | `{{1}}` = First Name · `{{2}}` = Project Name · `{{3}}` = Office Type · `{{4}}` = Offer |

### COPY → Meta template body

Hi {{1}},

Aapke clients pehli baar aapse milne se pehle… aapka office hi aapke business ki pehchaan ban jaata hai.

{{3}} at {{2}} sirf ek office nahi, balki Navlakha ke prime location par aapke business ki identity hai.

{{4}}

Photos sirf design dikhati hain...

Lekin site visit par hi aap us jagah ki value aur future growth feel kar paayenge.

Aaj ya kal ka ek short site visit reserve kar dein?

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `Book Site Visit` |
| Quick Reply | `Need More Info` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Miracle`

**{{3}}** `Premium Office Space`

**{{4}}** `Limited inventory available in the current release.`

---

## 3. `ssp_hot_miracle_commercial_3`

| Field | Value |
|-------|-------|
| **Category** | Marketing |
| **When** | Sent to a hot lead after multiple follow-ups to create curiosity and encourage a site visit |
| **Recipient** | Lead |
| **Variables** | `{{1}}` = First Name · `{{2}}` = Project Name · `{{3}}` = Office Type · `{{4}}` = Special Update |

### COPY → Meta template body

Hi {{1}},

Kabhi kabhi ek office...
Business nahi, poori brand image badal deta hai.

{{3}} at {{2}} isi tarah design ki gayi hai.

{{4}}

Is jagah ko photos mein dekhna aur personally experience karna — dono bilkul alag hain.

Sirf 20 minutes nikaliye...
Baaki decision aap khud le lenge.

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `Book Site Visit` |
| Quick Reply | `View Options` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Miracle`

**{{3}}** `Premium Office Space`

**{{4}}** `Premium offices are available in limited configurations.`

---

## 4. `ssp_hot_miracle_commercial_4`

| Field | Value |
|-------|-------|
| **Category** | Marketing |
| **When** | Sent to a hot lead considering an office purchase as a long-term business asset |
| **Recipient** | Lead |
| **Variables** | `{{1}}` = First Name · `{{2}}` = Project Name · `{{3}}` = Office Type · `{{4}}` = Offer |

### COPY → Meta template body

Hi {{1}},

Har mahine office ka rent dena ek expense hai...

Lekin {{3}} at {{2}} lena ek long-term business asset hai.

{{4}}

Jitni der wait karenge, utne options kam hote jayenge.

Ek 20-minute site visit hi kaafi hai decide karne ke liye ki yeh aapke business ke liye sahi opportunity hai ya nahi.

Kya main aapka visit schedule kar doon

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `Book Site Visit` |
| Quick Reply | `Talk to Advisor` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Miracle`

**{{3}}** `Premium Office Space`

**{{4}}** `Current launch benefits are available for selected units only.`

---

## 5. `ssp_hot_miracle_commercial_5`

| Field | Value |
|-------|-------|
| **Category** | Marketing |
| **When** | Sent to a hot commercial lead to encourage a site visit through growth and availability |
| **Recipient** | Lead |
| **Variables** | `{{1}}` = First Name · `{{2}}` = Project Name · `{{3}}` = Availability Update |

### COPY → Meta template body

Hi {{1}},

Smart business owners office sirf aaj ke liye nahi...
**Agle 10 saal ki growth** sochkar choose karte hain.

{{2}} mein kaafi enquiries aa rahi hain, aur kuch units already reserved ho chuki hain.

{{3}}

Decision lene se pehle ek site visit zaroor kariye...
Ho sakta hai yehi location aapke business ka next milestone ban jaaye.

Kya main aapke liye visit arrange kar doon?

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `Book Site Visit` |
| Quick Reply | `Check Availability` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Miracle`

**{{3}}** `A few offices in your preferred configuration are currently available.`

---

## 6. `ssp_hot_miracle_commercial_6`

| Field | Value |
|-------|-------|
| **Category** | Marketing / Utility (personalized follow-up) |
| **When** | Sent after the first commercial/showroom follow-up has not received a reply |
| **Recipient** | Lead |
| **Variables** | `{{1}}` = First Name · `{{2}}` = Project Name · `{{3}}` = What They Asked About |

### COPY → Meta template body

Hi {{1}}, let's talk numbers for a second on that {{3}} at {{2}}.

Rental value isn't guesswork — it comes down to three things:
1️⃣ Visibility — direct frontage at Indira Gandhi Square, one of Navlakha's busiest junctions.
2️⃣ Presence — double-height glass showrooms, the format brands actually shortlist for.
3️⃣ Access — a dedicated commercial entrance & lobby, separate from residential footfall.

Spaces that check all three rarely sit vacant — or rent cheap.

Worth seeing before it's someone else's decision.

⚡️ Book your site visit now!

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `Book Your Visit Now` |
| Quick Reply | `Call For More Information` |

### COPY → Meta sample values

**{{1}}** `Harshit` · **{{2}}** `Singapore Miracle` · **{{3}}** `ground floor showroom`

---

## 7. `ssp_hot_miracle_commercial_7`

| Field | Value |
|-------|-------|
| **Category** | Marketing / Utility (personalized follow-up) |
| **When** | Sent after the second commercial/showroom follow-up has not received a reply; final commercial-angle push before a booking-focused close |
| **Recipient** | Lead |
| **Variables** | `{{1}}` = First Name · `{{2}}` = Project Name · `{{3}}` = What They Asked About |

### COPY → Meta template body

Hi {{1}}, one more thing worth seeing before you decide on that {{3}} at {{2}}.

Double-height showrooms. Floor-to-ceiling glass. The exact format brands like Nike, Puma & Levi's actually shortlist — not because it looks nice, but because it's built to be seen.

That’s genuinely something you feel standing in front of it, not something a photo does justice to.

Ek baar saamne khade hokar dekhiye…
Tab samajh aa jaayega ki premium showroom sirf dikhta nahi, notice bhi hota hai.

Kya main aapke liye visit schedule kar doon?

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `Book Your Visit Now` |
| Quick Reply | `Call For More Information` |

### COPY → Meta sample values

**{{1}}** `Harshit` · **{{2}}** `Singapore Miracle` · **{{3}}** `showroom on the ground floor`

---

## 8. `ssp_hot_miracle_commercial_8`

| Field | Value |
|-------|-------|
| **Category** | Marketing |
| **When** | Sent to a hot lead who has interacted but hasn't booked a site visit |
| **Recipient** | Lead |
| **Variables** | `{{1}}` = First Name · `{{2}}` = Project Name · `{{3}}` = Office Type · `{{4}}` = Availability Update |

### COPY → Meta template body

Hi {{1}},

Kabhi kabhi sabse achhi opportunity woh hoti hai jo aap dekhte hi nahi.

**Sabse mehenga woh hota hai jo aap dekhte hi nahi.**

{{3}} at {{2}} ko shortlist karne se pehle ek baar personally dekhna banta hai.

{{4}}

Agar pasand na aaye, koi obligation nahi.

Lekin agar dekh hi nahi paaye... toh shayad baad mein regret ho.

Kya is week ek short site visit plan karein?

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `Book Your Visit Now` |
| Quick Reply | `Call For More Information` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Miracle`

**{{3}}** `Premium Office Space`

**{{4}}** `Current availability may change based on ongoing bookings.`

---

## 9. `ssp_hot_miracle_commercial_9`

| Field | Value |
|-------|-------|
| **Category** | Marketing |
| **When** | Sent to a hot lead to create urgency and encourage an immediate site visit |
| **Recipient** | Lead |
| **Variables** | `{{1}}` = First Name · `{{2}}` = Project Name · `{{3}}` = Office Type · `{{4}}` = Availability Update |

### COPY → Meta template body

Hi {{1}},

Business opportunities aur premium offices… dono zyada der tak wait nahi karte.

{{3}} at {{2}} ke liye enquiries kaafi active hain, isliye availability regularly change ho rahi hai.

{{4}}

Agar aap genuinely consider kar rahe hain, toh ek site visit jaldi plan kar lena better rahega.

Kal available option, zaroori nahi ki iss week bhi available ho.

Kya main aapke liye visit book kar doon?

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `Book Your Visit Now` |
| Quick Reply | `Call For More Information` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Miracle`

**{{3}}** `Premium Office Space`

**{{4}}** `Current inventory is being allotted on a first-confirmed basis.`

---

## 10. `ssp_hot_miracle_commercial_10`

| Field | Value |
|-------|-------|
| **Category** | Marketing |
| **When** | Sent when an exclusive offer or limited-period benefit is active for office units |
| **Recipient** | Lead |
| **Variables** | `{{1}}` = First Name · `{{2}}` = Project Name · `{{3}}` = Office Type · `{{4}}` = Offer Details |

### COPY → Meta template body

Hi {{1}},

🎉 Aapke liye ek **exclusive offer** available hai on {{3}} at {{2}}.

{{4}}

Ye benefit sirf eligible bookings ke liye hai aur offer availability ke hisaab se applicable rahega.

Bas ek site visit kijiye, office dekhiye aur agar pasand aaye toh isi offer ke saath apni preferred unit secure kar sakte hain.

Kya main aapke liye visit book kar doon?

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `Book Your Visit Now` |
| Quick Reply | `Call For More Information` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Miracle`

**{{3}}** `Premium Office Space`

**{{4}}** `Special launch benefits are currently available on selected office units for a limited period.`

---

<a id="project-miracle-residential"></a>

# MIRACLE — HOT LEADS: RESIDENTIAL (10 templates)

Use this sequence for engaged residential leads who have not yet booked a site visit. Its numbering is independent of the commercial hot-lead sequence.

| # | Template name |
|---|---------------|
| 1 | `ssp_hot_miracle_residential_1` |
| 2 | `ssp_hot_miracle_residential_2` |
| 3 | `ssp_hot_miracle_residential_3` |
| 4 | `ssp_hot_miracle_residential_4` |
| 5 | `ssp_hot_miracle_residential_5` |
| 6 | `ssp_hot_miracle_residential_6` |
| 7 | `ssp_hot_miracle_residential_7` |
| 8 | `ssp_hot_miracle_residential_8` |
| 9 | `ssp_hot_miracle_residential_9` |
| 10 | `ssp_hot_miracle_residential_10` |

### Runtime image-header mapping

Pass the corresponding value below as Interakt `template.headerValues[0]`. These are static, public Supabase Storage assets; no image URL is a body variable.

| Template | `headerValues[0]` |
|---|---|
| `ssp_hot_miracle_residential_1` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/miracle_r1.png` |
| `ssp_hot_miracle_residential_2` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/miracle_r2.png` |
| `ssp_hot_miracle_residential_3` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/miracle_r3.png` |
| `ssp_hot_miracle_residential_4` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/miracle_r4.jpeg` |
| `ssp_hot_miracle_residential_5` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/miracle_r5.png` |
| `ssp_hot_miracle_residential_6` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/miracle_r6.png` |
| `ssp_hot_miracle_residential_7` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/miracle_r7.png` |
| `ssp_hot_miracle_residential_8` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/miracle_r8.png` |
| `ssp_hot_miracle_residential_9` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/miracle_r9.png` |
| `ssp_hot_miracle_residential_10` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/miracle_r10.png` |

## 1. `ssp_hot_miracle_residential_1_9h`

| Field | Value |
|-------|-------|
| **Category** | Marketing |
| **When** | First follow-up to a hot residential lead who has shown interest but hasn't booked a site visit |
| **Recipient** | Lead |
| **Angle** | Memories / Emotional Introduction |
| **Variables** | `{{1}}` = First Name · `{{2}}` = Project Name · `{{3}}` = Apartment Type · `{{4}}` = Availability / Offer |

### COPY → Meta template body

Hi {{1}},

Ek ghar sirf deewaron se nahi banta...
*Wahan banti hain yaadein. ❤️*

{{3}} at {{2}} ko is tarah design kiya gaya hai ki har din ghar lautne ka ehsaas special lage.

{{4}}

Photos sirf rooms dikhati hain...
Site visit par aap apna future home imagine kar paayenge.

Is weekend ek visit plan karein?

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `Book Your Visit Now` |
| Quick Reply | `Call For More Information` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Miracle`

**{{3}}** `2 BHK Premium Apartment`

**{{4}}** `Selected premium apartments are currently available.`

IMG link : https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/miracle_r1.png

---

## 2. `ssp_hot_miracle_residential_2`

| Field | Value |
|-------|-------|
| **Category** | Marketing |
| **When** | Follow-up to build emotional connection with the idea of coming home |
| **Recipient** | Lead |
| **Angle** | Belonging / Feeling of Home |
| **Variables** | `{{1}}` = First Name · `{{2}}` = Project Name · `{{3}}` = Apartment Type · `{{4}}` = Availability / Offer |

### COPY → Meta template body

Hi {{1}},

**Ghar wahi hota hai... jahan har din ghar lautne ka mann kare. ❤️**

{{3}} at {{2}} sirf ek apartment nahi, balki aapke family ke liye woh jagah ho sakti hai jahan hazaaron yaadein banengi.

{{4}}

Ek baar family ke saath site visit zaroor kariye...

Ho sakta hai yehi ghar aap sabko pehli nazar mein pasand aa jaaye.

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `Book Your Visit Now` |
| Quick Reply | `Call For More Information` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Miracle`

**{{3}}** `2 BHK Premium Apartment`

**{{4}}** `A few premium residences are currently available for site visits.`

---

## 3. `ssp_hot_miracle_residential_3`

| Field | Value |
|-------|-------|
| **Category** | Marketing |
| **When** | Sent to help a hot lead imagine their future lifestyle in the property |
| **Recipient** | Lead |
| **Angle** | Future Visualization |
| **Variables** | `{{1}}` = First Name · `{{2}}` = Project Name · `{{3}}` = Apartment Type · `{{4}}` = Availability / Offer |

### COPY → Meta template body

Hi {{1}},

Ek minute ke liye imagine kijiye...

Subah apni balcony mein coffee ☕...
Shaam family ke saath quality time... ❤️

Aur har din ek aise ghar mein jo dekhte hi sukoon de.

{{3}} at {{2}} shayad wahi jagah ho jise aap apna keh sakein.

{{4}}

Ek baar site visit kijiye...
Ho sakta hai aapko apna agla ghar mil jaaye.

### COPY → Meta buttons

| Quick Reply | `Book Your Visit Now` |
| Quick Reply | `Call For More Information` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Miracle`

**{{3}}** `2 BHK Premium Apartment`

**{{4}}** `Selected residences are currently available for viewing.`

---

## 4. `ssp_hot_miracle_residential_4`

| Field | Value |
|-------|-------|
| **Category** | Marketing |
| **When** | Sent to position the home around comfort and peace after everyday life |
| **Recipient** | Lead |
| **Angle** | Peace / Coming Home |
| **Variables** | `{{1}}` = First Name · `{{2}}` = Project Name · `{{3}}` = Apartment Type · `{{4}}` = Availability / Offer |

### COPY → Meta template body

Hi {{1}},

Din bhar ki bhaag-daud ke baad...

**Har kisi ko ek aisi jagah chahiye jise woh sukoon se "ghar" keh sake. ❤️**

{{3}} at {{2}} ko comfort aur peace ko dhyan mein rakhkar design kiya gaya hai.

{{4}}

Ek baar site visit zaroor kariye...

Ho sakta hai jis ghar ki aap talaash kar rahe hain, woh yahi ho.

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `Book Your Visit Now` |
| Quick Reply | `Call For More Information` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Miracle`

**{{3}}** `2 BHK Premium Apartment`

**{{4}}** `Selected residences are currently available for viewing.`

---

## 5. `ssp_hot_miracle_residential_5`

| Field | Value |
|-------|-------|
| **Category** | Marketing |
| **When** | Sent after emotional follow-ups to create curiosity and move the lead toward experiencing the property |
| **Recipient** | Lead |
| **Angle** | Curiosity / "Yehi Chahiye" Feeling |
| **Variables** | `{{1}}` = First Name · `{{2}}` = Project Name · `{{3}}` = Apartment Type · `{{4}}` = Availability / Offer |

### COPY → Meta template body

Hi {{1}},

Har ghar woh **"yehi chahiye"** wala feeling nahi deta. ❤️

{{3}} at {{2}} ko ek baar khud experience kijiye.

{{4}}

Bas ek site visit...

Ho sakta hai baaki projects dekhne ki zarurat hi na pade.

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `Book Your Visit Now` |
| Quick Reply | `Call For More Information` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Miracle`

**{{3}}** `2 BHK Premium Apartment`

**{{4}}** `Premium residences are currently available for viewing.`

---

## 6. `ssp_hot_miracle_residential_6`

| Field | Value |
|-------|-------|
| **Category** | Marketing |
| **When** | Sent to bring family and parents into the purchase decision |
| **Recipient** | Lead |
| **Angle** | Parents / Family Approval |
| **Variables** | `{{1}}` = First Name · `{{2}}` = Project Name · `{{3}}` = Apartment Type · `{{4}}` = Availability / Offer |

### COPY → Meta template body

Hi {{1}},

Kabhi kabhi apne parents ko unke sapno ka ghar dikhana bhi hota hai. ❤️

{{3}} at {{2}} sirf aapke liye nahi, poori family ke comfort aur khushiyon ko dhyan mein rakhkar design ki gayi hai.

{{4}}

Ek baar apne parents ke saath site visit zaroor kariye...

Ho sakta hai unka jawab hi aapka decision aasaan bana de.

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `Book Your Visit Now` |
| Quick Reply | `Call For More Information` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Miracle`

**{{3}}** `2 BHK Premium Apartment`

**{{4}}** `Selected residences are currently available for viewing.`

---

## 7. `ssp_hot_miracle_residential_7`

| Field | Value |
|-------|-------|
| **Category** | Marketing |
| **When** | Sent to a hot lead who appears interested but is hesitating to take the next step |
| **Recipient** | Lead |
| **Angle** | Decision Confidence / Low Pressure |
| **Variables** | `{{1}}` = First Name · `{{2}}` = Project Name · `{{3}}` = Apartment Type · `{{4}}` = Availability / Offer |

### COPY → Meta template body

Hi {{1}},

Ghar khareedne ka decision jaldi nahi lena chahiye...

**Lekin bina dekhe bhi nahi lena chahiye.**

{{3}} at {{2}} ko ek baar personally dekh lijiye.

{{4}}

Agar pasand na aaye, koi obligation nahi.

Lekin agar pasand aa gaya...

Toh shayad aap apna dream home dhoondh chuke hon.

Kya is weekend ek site visit plan karein?

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `Book Your Visit Now` |
| Quick Reply | `Call For More Information` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Miracle`

**{{3}}** `2 BHK Premium Apartment`

**{{4}}** `Selected residences are currently available for viewing.`

---

## 8. `ssp_hot_miracle_residential_8`

| Field | Value |
|-------|-------|
| **Category** | Marketing |
| **When** | Sent when availability urgency exists |
| **Recipient** | Lead |
| **Angle** | Availability / Urgency |
| **Variables** | `{{1}}` = First Name · `{{2}}` = Project Name · `{{3}}` = Apartment Type · `{{4}}` = Latest Availability Update |

### COPY → Meta template body

Hi {{1}},

Sahi ghar dhoondhne mein waqt lagta hai...

**Lekin achhe ghar zyada der tak wait nahi karte. ⏳**

{{3}} at {{2}} ke liye enquiries active hain aur availability time ke saath change ho sakti hai.

{{4}}

Agar yeh aapki shortlist mein hai, toh ek site visit jaldi plan kar lena better rahega.

Kal available option, zaroori nahi ki iss week bhi available ho.

Kya main aapke liye visit reserve kar doon?

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `Book Your Visit Now` |
| Quick Reply | `Call For More Information` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Miracle`

**{{3}}** `2 BHK Premium Apartment`

**{{4}}** `Current availability is subject to ongoing bookings.`

---

## 9. `ssp_hot_miracle_residential_9`

| Field | Value |
|-------|-------|
| **Category** | Marketing |
| **When** | Sent when an actual special offer or limited-period benefit is active |
| **Recipient** | Lead |
| **Angle** | Exclusive Offer + Urgency |
| **Variables** | `{{1}}` = First Name · `{{2}}` = Project Name · `{{3}}` = Apartment Type · `{{4}}` = Offer Details |

### COPY → Meta template body

Hi {{1}},

🎉 Aapke liye **{{3}} at {{2}}** par ek **exclusive limited-period benefit** available hai.

{{4}}

Yeh offer sirf selected bookings ke liye hai aur availability ke saath change ho sakta hai.

Ek site visit kijiye, apartment dekhiye...

Aur agar pasand aaye, toh isi benefit ke saath apna preferred home secure kar sakte hain.

Kya main aapke liye visit schedule kar doon?

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `Claim Offer` |
| Quick Reply | `Book Site Visit` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Miracle`

**{{3}}** `2 BHK Premium Apartment`

**{{4}}** `Special benefits are currently available on selected residences for a limited period.`

---

## 10. `ssp_hot_miracle_residential_10`

| Field | Value |
|-------|-------|
| **Category** | Marketing |
| **When** | Final follow-up to a hot residential lead before moving them out of the active hot-lead sequence |
| **Recipient** | Lead |
| **Angle** | Final Follow-up / Regret Avoidance |
| **Variables** | `{{1}}` = First Name · `{{2}}` = Project Name · `{{3}}` = Apartment Type · `{{4}}` = Final Availability / Offer Update |

### COPY → Meta template body

Hi {{1}},

Bas ek chhota sa sawaal...

**Agar yehi woh ghar hua jise aap dhoondh rahe the... aur aapne ek baar dekhna bhi zaroori na samjha?**

{{3}} at {{2}} ko decide karne se pehle sirf ek site visit de dijiye.

{{4}}

Ho sakta hai aap ka risk bahut chhota hai...

Lekin sahi ghar miss karne ka regret bahut bada ho sakta hai.

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `One Last Visit` |
| Quick Reply | `Call Me` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Miracle`

**{{3}}** `2 BHK Premium Apartment`

**{{4}}** `Selected residences are currently available for viewing.`

---

<a id="project-one-street"></a>

# ONE STREET — HOT LEADS: COMMERCIAL (10 templates)

Use this sequence for hot One Street leads who have shown genuine interest but have not booked a site visit. All templates are **Marketing** templates for the lead and use: `{{1}}` first name, `{{2}}` project name, `{{3}}` commercial space type, and `{{4}}` the verified availability/project update.

### Runtime image-header mapping

Pass the corresponding value below as Interakt `template.headerValues[0]`. These are static, public Supabase Storage assets; no image URL is a body variable.

| Template | `headerValues[0]` |
|---|---|
| `ssp_hot_onestreet_1` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/onestreet_1.png` |
| `ssp_hot_onestreet_2` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/onestreet_2.png` |
| `ssp_hot_onestreet_3` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/onestreet_3.png` |
| `ssp_hot_onestreet_4` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/onestreet_4.png` |
| `ssp_hot_onestreet_5` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/onestreet_5.png` |
| `ssp_hot_onestreet_6` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/onestreet_6.png` |
| `ssp_hot_onestreet_7` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/onestreet_7.png` |
| `ssp_hot_onestreet_8` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/onestreet_8.png` |
| `ssp_hot_onestreet_9` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/onestreet_9.png` |
| `ssp_hot_onestreet_10` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/onestreet_10.png` |

## 1. `ssp_hot_onestreet_1`

**When:** Initial hot-lead follow-up before a site visit is booked.

### COPY → Meta template body

```text
Hi {{1}},

Har commercial property sirf space deti hai...

Lekin har jagah business nahi banati.

{{3}} at {{2}} ko un businesses ke liye plan kiya gaya hai jo visibility, footfall aur long-term growth chahte hain.

{{4}}

Brochure aur photos sirf project dikhate hain...

Lekin ek site visit hi batati hai ki aapka business yahan kitna grow kar sakta hai.

Sirf 20 minutes dijiye... ho sakta hai aapko apne business ka next address mil jaaye.

Kya main aapke liye ek site visit schedule kar doon?
```

**Buttons:** 
| Quick Reply | `Book Your Visit Now` |
| Quick Reply | `Call For More Information` |

**Sample values:** `Harshit` · `Singapore One Street` · `Premium Commercial Space` · `Selected commercial units are currently available for site visits.`

---

## 2. `ssp_hot_onestreet_2`

**When:** After the initial follow-up, to highlight business visibility.

### COPY → Meta template body

```text
Hi {{1}},

Ek successful business ki sabse badi strength sirf uska product nahi hota...

Uski visibility hoti hai.

Jitne zyada log aapko dekhte hain...

Utne zyada log aapko yaad rakhte hain.

{{3}} at {{2}} ko excellent visibility ke liye design kiya gaya hai.

{{4}}

Bas sahi address chahiye hota hai.

Ek baar site visit karke khud experience kijiye.
```

**Buttons:** 
| Quick Reply | `Book Your Visit Now` |
| Quick Reply | `Call For More Information` |
**Sample values:** `Harshit` · `Singapore One Street` · `Premium Commercial Space` · `Designed to offer excellent visibility in a premium commercial destination.`

---

## 3. `ssp_hot_onestreet_3`

**When:** After the visibility follow-up, to introduce the business ecosystem.

### COPY → Meta template body

```text
Hi {{1}},

Jahan log sirf shopping ke liye nahi, experience ke liye bhi aate hain...

{{2}} ko isi vision ke saath develop kiya gaya hai — jahan shopping, cafés, restaurants, offices aur entertainment ek hi ecosystem ka hissa hain.

{{3}}

Jitni der log rukte hain...

Utne hi zyada opportunities businesses ke liye banti hain.

Ek baar site visit kijiye...

Ho sakta hai yahi jagah aapke business ki next success story ban jaaye.
```

**Buttons:** `Book Site Visit` · `Explore Project`
**Sample values:** `Harshit` · `Singapore One Street` · `Premium Commercial Space` · `Designed as a vibrant commercial destination with retail, dining, offices and lifestyle experiences.`

---

## 4. `ssp_hot_onestreet_4`

**When:** To position the project around footfall and business activity.

### COPY → Meta template body

```text
Hi {{1}},

Ek commercial space ki asli value uske size se nahi...

Uske footfall se decide hoti hai.

Jahan log aate hain...

Wahin businesses grow karte hain.

Isi vision ke saath {{2}} ko ek vibrant shopping & business destination ke roop mein develop kiya gaya hai.

{{3}}

Business mein sabse bada investment sirf property nahi hota...

Sahi jagah hoti hai.

Ek baar site visit kijiye...

Ho sakta hai aapko wahi location mil jaaye jiska aapka business intezaar kar raha tha.
```

**Buttons:** `Book Site Visit` · `Know More`
**Sample values:** `Harshit` · `Singapore One Street` · `Premium Commercial Space Designed to create a lively commercial environment with shopping, dining and entertainment experiences.`

---

## 5. `ssp_hot_onestreet_5`

**When:** To position One Street as a premium business address.

### COPY → Meta template body

```text
Hi {{1}},

Business sirf products se nahi...

Pehli impression se bhi banta hai.

Aur pehli impression aksar shuru hoti hai...

Aapke business address se.

{{2}} at {{3}} sirf ek commercial space nahi, balki ek premium identity hai jo aapke brand ko alag pehchaan deti hai.

{{4}}

Kabhi kabhi business ko next level par le jaane ke liye...

Sirf location nahi, sahi address chahiye hota hai.
```

**Buttons:** `Book Site Visit` · `View Options`
**Sample values:** `Harshit` · `Premium Commercial Space` · `Singapore One Street` · `Crafted to give businesses a premium presence in one of the city's most prominent commercial destinations.`

---

## 6. `ssp_hot_onestreet_6`

**When:** After multiple interactions, to create urgency around the business opportunity.

### COPY → Meta template body

```text
Hi {{1}},

Har din ka delay ek opportunity miss karwa sakta hai.

Ek average location roz opportunities chheen sakti hai.

Isi liye successful businesses pehle location decide karte hain, baaki planning baad mein karte hain.

{{2}} at {{3}} ko ek baar khud dekh lijiye.

{{4}}

Ho sakta hai ye sirf ek site visit ho...

Ya phir aapke business ka agla turning point.
```

**Buttons:** `Book Site Visit` · `Talk to Advisor`
**Sample values:** `Harshit` · `Premium Commercial Space` · `Singapore One Street` · `Selected commercial units are currently available for site visits.`

---

## 7. `ssp_hot_onestreet_7`

**When:** To focus on long-term commercial and investment potential.

### COPY → Meta template body

```text
Hi {{1}},

Commercial property sirf khareedi nahi jaati...

Usse future income ke liye choose kiya jaata hai.

Ek aisi location jahan businesses aana chahein...

Wahin investors bhi invest karna pasand karte hain.

{{2}} at {{3}} isi vision ke saath develop ki gayi hai — jahan business ecosystem aur long-term potential ek saath milte hain.

{{4}}

Ek site visit ke baad aap sirf project nahi...

Uske future potential ko bhi dekh paayenge.

Kya main aapke liye visit schedule kar doon?
```

**Buttons:** `Book Site Visit` · `Investment Details`
**Sample values:** `Harshit` · `Premium Commercial Space` · `Singapore One Street` · `Commercial units are currently available for site visits and investment discussions.`

---

## 8. `ssp_hot_onestreet_8`

**When:** To highlight the project's day-to-evening business ecosystem.

### COPY → Meta template body

```text
Hi {{1}},

Har commercial project subah khulta hai...

Lekin har project shaam ke baad bhi zinda nahi rehta.

{{2}} ko sirf ek commercial building nahi...

Balki ek all-day business destination ke vision ke saath develop kiya gaya hai.

Shopping, cafés, restaurants, offices aur entertainment...

Ek aisa ecosystem jo din bhar activity create karta hai.

{{3}}

Jab destination active hoti hai...

Tab businesses ke liye opportunities bhi badhti hain.
```

**Buttons:** `Book Site Visit` · `Explore Project`
**Sample values:** `Harshit` · `Singapore One Street` · `Premium Commercial Space Designed as a vibrant destination with shopping, dining, offices and entertainment experiences.`

---

## 9. `ssp_hot_onestreet_9`

**When:** When current commercial availability or launch benefits are active.

### COPY → Meta template body

```text
Hi {{1}},

Agar aap commercial space seriously consider kar rahe hain...

Toh ye sahi waqt hai project ko khud dekhne ka.

{{2}}

Ek site visit se aap location, visibility aur poore business ecosystem ko personally experience kar paayenge.

Ho sakta hai aap decision baad mein lein...

Lekin pehla step aaj hi liya ja sakta hai.

Kya main aapke liye site visit reserve kar doon?
```

**Buttons:** `Reserve My Visit` · `View Availability`
**Sample values:** `Harshit` · `Current commercial inventory and launch benefits are available on selected units.`

---

## 10. `ssp_hot_onestreet_10`

**When:** Final hot-lead follow-up before moving the lead out of the active sequence.

### COPY → Meta template body

```text
Hi {{1}},

Bas ek chhota sa sawaal...

Agar yehi woh jagah hui jahan aapka business agle 10 saal grow kar sakta tha... aur aapne ek baar dekhna bhi zaroori na samjha?

{{2}} at {{3}} ko decide karne se pehle sirf ek site visit de dijiye.

{{4}}

Ho sakta hai aap visit ke baad “No” bolkar laut aayein...

Aur ho sakta hai aap apne business ke next address ke saath laut aayein.

Ek visit ka risk bahut chhota hai...

Lekin sahi opportunity miss karne ka regret bahut bada ho sakta hai.

Kya main aapke liye ek convenient site visit reserve kar doon?
```

**Buttons:** `Book Site Visit` · `Call Me`
**Sample values:** `Harshit` · `Premium Commercial Space` · `Singapore One Street` · `Selected commercial units are currently available for site visits.`

---

<a id="project-oracle"></a>

# ORACLE CITY — HOT LEADS: PLOTS (11 templates)

Use these **Marketing** templates for hot Oracle City plot leads. Unless a template notes otherwise, variables are: `{{1}}` first name, `{{2}}` project name, `{{3}}` plot size, and `{{4}}` verified project update. Standard sample values are `Harshit` · `Oracle City` · `1000 sq.ft Plot` · `Selected residential plots are currently available for guided site visits.`

## 1. `ssp_hot_oracle_plot_1`

**When:** First follow-up to a hot lead who has shown interest but has not booked a site visit.

```text
Hi {{1}}! 🏡

Har sapno ka ghar...

Ek plot se hi shuru hota hai. ❤️

Ek din...

Isi zameen par aapke ghar ka entrance hoga...

Bachchon ki hasi hogi...

Family ki khushiyan hongi...

Aur har shaam ghar lautne ka sukoon hoga.

{{2}} at {{3}} sirf ek plot nahi...

Woh pehla kadam hai us ghar ki taraf jiska sapna aap saalon se dekh rahe hain.

{{4}}

Ek baar site visit zaroor kijiye...

Ho sakta hai aaj aap sirf ek plot dekhne aayein...

Aur kal isi jagah apna dream home imagine karne lagen. ✨
```
### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `1000 sq.ft Plot`

**{{3}}** `Oracle City`  

**{{4}}** `Selected residential plots are currently available for guided site visits.`

**Buttons:** `Book Site Visit` · `View Plots`

---

## 2. `ssp_hot_oracle_plot_2`

**When:** Nurturing follow-up to a hot lead who has shown interest but has not committed.
**Variables:** `{{1}}` first name · `{{2}}` sender name

```text
Namaste {{1}},

Aapne Oracle City ke baare mein poochha tha – socha ek baar phir se connect karun. 🌿🏡

100 plots hain – 800, 1000, 1200 sq. ft. Rau Bypass ki growing location mein. Covered campus, 24x7 security, gardens, underground electric lines, concrete roads – sab kuch planned hai.

Mujhe pata hai ki decision easy nahi hota. Isliye main chahti hoon ki aap ek baar aake dekhiye – baaki sab baad mein. 🌸

Aur haan, humein aapko site dikhane ka mauka dein. Kya main aapke liye visit schedule kar doon?

– {{2}}

Sarthak singapore Group
```

**Buttons:** `Book Site Visit` · `Know More`
**Sample values:** `Raj` · `Team Sarthak Singapore Group`

---

## 3. `ssp_hot_oracle_plot_3`

**When:** To position Oracle City as a peaceful place to build a home.

```text
Hi {{1}}! 🌿

Kabhi sirf sukoon ke liye ghar choose kiya hai?

Har din traffic aur shor nahi...

Kabhi kabhi greenery aur peace bhi zaroori hoti hai.

{{2}} at {{3}} ek aisi jagah hai jahan aap apne family ke saath sukoon bhari zindagi imagine kar sakte hain.

{{4}}

Ek baar site visit zaroor kijiye. ❤️
```

**Buttons:** `Book Site Visit` · `View Location`

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `1000 sq.ft Plot`

**{{3}}** `Oracle City`  

**{{4}}** `Selected residential plots are currently available for guided site visits.`

---

## 4. `ssp_hot_oracle_plot_4`

**When:** To position Oracle City as the perfect place for a happy family.

```text
Hi {{1}}! ❤️

Sabse achhi investment...

Apni family ki khushi hoti hai.

Ek secure campus...

Green surroundings...

Aur apni marzi se bana hua ghar.

{{2}} at {{3}} mein yahi sab shuru hota hai.

{{4}}

Ek site visit kijiye...

Ho sakta hai yahi jagah aapke family ka next address ban jaaye. 🏡
```

**Buttons:** `Book Site Visit` · `Know More`


### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `1000 sq.ft Plot`

**{{3}}** `Oracle City`  

**{{4}}** `Selected residential plots are currently available for guided site visits.`

---

## 5. `ssp_hot_oracle_plot_5`

**When:** To encourage the lead to stop waiting and start building their dream home.

```text
Hi {{1}}! 😊

Sapno ka ghar calendar dekhkar nahi banta...

Ek decision lekar banta hai. 🏡

{{2}} at {{3}} uss decision ka pehla kadam ho sakta hai.

{{4}}

Ek baar site visit kijiye...

Ho sakta hai yahi woh jagah ho jahan aap apna future dekh lein.
```

**Buttons:** `Book Site Visit` · `Know More`

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Oracle City`

**{{3}}** `1000 sq.ft Plot`

**{{4}}** `Selected residential plots are currently available for guided site visits.`

---

## 6. `ssp_hot_oracle_plot_6`

**When:** To inspire the first step toward owning a home.

```text
Hi {{1}}! ❤️

Ek din apna ghar toh sab banana chahte hain...

Sawaal sirf itna hai... shuruaat kab karenge?

{{3}} at {{2}} aapke uss sapne ka pehla kadam ho sakta hai.

{{4}}

Ek baar site visit kijiye...

Ho sakta hai yahi se aapke apne ghar ki kahani shuru ho. 🏡
```

**Buttons:** `Book Site Visit` · `View Plots`

---

## 7. `ssp_hot_oracle_plot_7`

**When:** To encourage the lead to see the project before deciding.

```text
Hi {{1}}! 👋

Har achha decision...

Ek site visit ke baad hi liya jaata hai.

Photos sirf project dikhati hain...

Site visit uska feel karwati hai.

{{3}} at {{2}} ko ek baar personally dekhiye.

{{4}}

Ho sakta hai yahi woh jagah ho jise aap kaafi time se dhoond rahe the. ❤️
```

**Buttons:** `Book Site Visit` · `Schedule Now`

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `1000 sq.ft Plot`

**{{3}}** `Oracle City`   

**{{4}}** `Selected residential plots are currently available for guided site visits.`
---

## 8. `ssp_hot_oracle_plot_8`

**When:** To create the feeling of owning a piece of land.

```text
Hi {{1}}! ❤️

“Apni zameen...”

Ye do shabd hi alag sukoon dete hain.

{{3}} at {{2}} sirf ek plot nahi...

Kal ka aapka permanent address ho sakta hai.

{{4}}

Ek baar site visit kijiye...

Ho sakta hai yahi woh jagah ho jise aap “apni” kehna chahein. 🏡
```

**Buttons:** `Book Site Visit` · `Know More`

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `1000 sq.ft Plot`

**{{3}}** `Oracle City`

**{{4}}** `Selected residential plots are currently available for guided site visits.`

---

## 9. `ssp_hot_oracle_plot_9`

**When:** To encourage thoughtful decision-making before purchasing a plot.

```text
Hi {{1}}! 😊

Plot baar-baar nahi kharida jaata...

Isliye sahi jagah chunna zaroori hota hai. 📍

{{2}} at {{3}} ko ek baar personally dekhiye.

{{4}}

Ho sakta hai yahi woh decision ho...

Jiske liye aap future mein khud ko thank you kahenge. ❤️
```

**Buttons:** `Book Site Visit` · `View Location`

### COPY → Meta sample values

*{{1}}* ⁠ Harshit ⁠

*{{2}}* ⁠ 1000 sq.ft Plot ⁠

*{{3}}* ⁠ Oracle City ⁠

*{{4}}* ⁠ Selected residential plots are currently available for guided site visits. ⁠

---

## 10. `ssp_hot_oracle_plot_10`

**When:** Final follow-up to a hot lead before marking the lead inactive.

```text
Hi {{1}}! ❤️

Bas ek chhota sa sawaal...

Agar 10 saal baad isi jagah...

Aapka apna ghar khada ho...

Toh kya aap khush honge ki aaj aapne sirf ek site visit ke liye waqt nikala tha?

{{3}} at {{2}} aapke uss sapne ki shuruaat ho sakta hai.

{{4}}

Ek baar aaiye... baaki decision baad mein lijiye. 🏡
```

**Buttons:** `Book Site Visit` · `Visit This Weekend`

### COPY → Meta sample values

*{{1}}* ⁠ Harshit ⁠

*{{2}}* ⁠ 1000 sq.ft Plot ⁠

*{{3}}* ⁠ Oracle City ⁠

*{{4}}* ⁠ Selected residential plots are currently available for guided site visits. ⁠

---

<a id="project-virasat"></a>

# GRAND VIRASAT — HOT LEADS: PREMIUM PLOTS

Use these **Marketing** templates for hot The Grand Virasat plot leads. Standard variables: `{{1}}` first name, `{{2}}` project name, `{{3}}` plot size, `{{4}}` verified availability/project update. Standard sample values: `Harshit` · `The Grand Virasat` · `4000 sq.ft Premium Plot` · `Selected premium estate plots are currently available for guided site visits.`

### Runtime image-header mapping

Pass the corresponding value below as Interakt `template.headerValues[0]`. These are static, public Supabase Storage assets; no image URL is a body variable.

| Template | `headerValues[0]` |
|---|---|
| `ssp_hot_virasat_plot_1` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/virasat_1.jpeg` |
| `ssp_hot_virasat_plot_2` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/virasat_2.jpeg` |
| `ssp_hot_virasat_plot_3` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/virasat_3.jpeg` |
| `ssp_hot_virasat_plot_4` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/virasat_4.jpeg` |
| `ssp_hot_virasat_plot_5` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/virasat_5.jpeg` |
| `ssp_hot_virasat_plot_6` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/virasat_6.jpeg` |
| `ssp_hot_virasat_plot_7` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/virasat_7.jpeg` |
| `ssp_hot_virasat_plot_8` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/virasat_8.jpeg` |
| `ssp_hot_virasat_plot_9` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/virasat_9.jpeg` |

## 1. `ssp_hot_virasat_plot_1`

**When:** First follow-up before a site visit is booked.

```text
Hi {{1}} 👋

Har plot par ghar ban sakta hai...

Lekin har plot aapke palace ke layak nahi hota. 👑

{{2}} at {{3}} sirf zameen nahi...

Ek aisa address hai jo space, prestige aur legacy — teeno ko ek saath define karta hai.

200-acre estate, grand planning aur 4000, 8000 & 12000 sq.ft plot options is project ko ordinary plotting se completely alag banate hain.

{{4}}

Ek baar site visit kijiye...

Ho sakta hai aap sirf plot dekhne aayein,

Aur wapas apne family name ke layak address shortlist karke jaayein. ✨
```

**Buttons:** `Book Site Visit` · `Explore Virasat`

### COPY → Meta sample values

*{{1}}* ⁠ Harshit ⁠

*{{2}}* ⁠ 4000 sq.ft Premium Plot ⁠

*{{3}}* ⁠ The Grand Virasat ⁠

*{{4}}* ⁠ Selected premium plots are currently available for site visits. ⁠

---

## 2. `ssp_hot_virasat_plot_2`

**When:** To highlight the luxury lifestyle of The Grand Virasat.

```text
Hi {{1}}! 🌿

Luxury sirf bade ghar se nahi aati...

Luxury us lifestyle se aati hai jo har din jeeya jaata hai. ✨

Sochiye...

Subah greenery ke beech walk...
Weekend par family ke saath open spaces...
Shaam ko ek peaceful township mein apna waqt...

{{2}} at {{3}} ek thoughtfully planned estate hai jahan nature, open spaces aur modern lifestyle ek saath milte hain. 20+ themed gardens everyday life ke aur kareeb nature laate hain.

{{4}}

Ek baar site visit kijiye...

Ho sakta hai aap sirf ek plot dekhne aayein...

Aur ek aisi lifestyle imagine karke lautain jise aap hamesha jeena chahenge. ❤️
```

**Buttons:** `Book Site Visit` · `Explore Lifestyle`

### COPY → Meta sample values

*{{1}}* ⁠ Harshit ⁠

*{{2}}* ⁠ 4000 sq.ft Premium Plot ⁠

*{{3}}* ⁠ The Grand Virasat ⁠

*{{4}}* ⁠ Premium plots are available for guided site visits. ⁠

---

## 3. `ssp_hot_virasat_plot_3`

**When:** To position The Grand Virasat as a prestigious address.

```text
Hi {{1}}! 👑

Aap sirf ghar nahi banate...

Log aapka address dekhkar aapki pehchaan bhi banate hain.

Ek premium address sirf location nahi hota...

Woh aapki choices, lifestyle aur standard ko bhi reflect karta hai.

{{2}} at {{3}} un logon ke liye design kiya gaya hai jo sirf bada ghar nahi...

Ek timeless identity banana chahte hain.

{{4}}

Ek baar site visit kijiye...

Ho sakta hai aap sirf ek premium plot dekhne aayein...

Aur ek aisa address choose karke jaayein jis par aapko saalon tak garv ho. ✨
```

**Buttons:** `Book Site Visit` · `Explore Estate`

---

## 4. `ssp_hot_virasat_plot_4`

**When:** To emphasize the value of an exclusive community.

```text
Hi {{1}}! 👋

Ghar kharidte waqt sirf plot mat dekhiye...

Yeh bhi dekhiye ki aapke padosi kaun honge.

Ek premium lifestyle sirf bade ghar se nahi banti...

Achhi community se bhi banti hai.

{{2}} ek thoughtfully planned estate hai, jahan har family sirf ghar nahi...

Ek quality lifestyle choose karti hai. Yeh 800+ families aur like-minded residents ke liye planned community hai.

{{3}}

Ek baar site visit kijiye...

Ho sakta hai aap sirf ek premium plot na dekhein...

Balki ek aisi community dekhein jiska hissa banne par aapko garv ho. ❤️
```


**Buttons:** `Book Site Visit` · `Explore Community`

### COPY → Meta sample values

*{{1}}* ⁠ Harshit ⁠

*{{2}}* ⁠ The Grand Virasat ⁠

*{{3}}* ⁠ 4000 sq.ft Premium Plot ⁠

---

## 5. `ssp_hot_virasat_plot_5`

**When:** To showcase grandeur and premium estate planning.

```text
Hi {{1}}! 👑

First impressions ghar ke andar nahi...

Gate se shuru hote hain.

Har premium address ki ek pehchaan hoti hai...

Aur woh uske grand arrival se shuru hoti hai.

{{2}} mein thoughtfully planned entrance, wide internal roads aur estate-style planning har entry ko ek premium experience bana dete hain.

{{3}}

Ek baar site visit kijiye...

Tab samajh aayega ki kuch addresses sirf dekhe nahi jaate... mehsoos kiye jaate hain. ✨
```

**Buttons:** `Book Site Visit` · `Experience Virasat`


---

## 6. `ssp_hot_virasat_plot_6`

**When:** To highlight the wellness lifestyle at The Grand Virasat.

```text
Hi {{1}}! 🌿

Aaj luxury ka matlab sirf bada ghar nahi...

Apne liye waqt nikal pana bhi hai. ❤️

Sochiye...

Subah greenery ke beech walk...
Yoga ke saath open spaces mein quality time...
Aur weekend bina city se bahar jaaye refresh ho jaana.

{{2}} ko isi lifestyle ko dhyan mein rakhkar design kiya gaya hai—jahan nature, wellness aur modern living ek saath aate hain.

{{3}}

Ek baar site visit kijiye...

Ho sakta hai aap sirf ek premium plot dekhne aayein...

Aur wapas ek aisi lifestyle imagine karke jaayein jo har din ko aur behtar bana de. ✨
```

**Buttons:** `Book Site Visit` · `Explore Lifestyle`

### COPY → Meta sample values

*{{1}}* ⁠ Harshit ⁠

*{{2}}* ⁠ The Grand Virasat ⁠

*{{3}}* ⁠ 4000 sq.ft Premium Plot ⁠

---

## 7. `ssp_hot_virasat_plot_7`

**When:** To position The Grand Virasat as a legacy for future generations.

```text
Hi {{1}}! 👑

Har generation ko ek Virasat milti hai...

Sawaal sirf itna hai... aap apni generation ko kya denge? ❤️

Kuch log sirf properties chhodte hain...

Aur kuch log... ek pehchaan.

Ek aisa ghar jise dekhkar agli generation bhi garv mehsoos kare.

{{2}} at {{3}} sirf ek premium plot nahi...

Ek legacy hai jo waqt ke saath aur khaas banti jaati hai.

{{4}}

Ek baar site visit zaroor kijiye...

Ho sakta hai aap sirf ek estate dekhne aayein...

Aur wapas apni family ki agli Virasat imagine karke jaayein. ✨
```

**Buttons:** `Book Site Visit` · `Know More`

### COPY → Meta sample values

*{{1}}* ⁠ Harshit ⁠

*{{2}}* ⁠ 4000 sq.ft Premium Plot ⁠

*{{3}}* ⁠ The Grand Virasat ⁠

*{{4}}* ⁠ Selected premium estate plots are currently available for guided site visits.

---

## 8. `ssp_hot_virasat_plot_8`

**When:** Final plot-focused follow-up before marking the lead inactive.

```text
Hi {{1}}! 👑

Bas ek chhota sa sawaal...

Aaj se 25 saal baad...

Jab aap apne ghar ke lawn mein shaam ki chai pee rahe hon...

Bachche bade ho chuke hon...

Aur ghar ke bahar aapke family naam ki pehchaan khadi ho...

Toh kya aap khush honge ki aaj aapne sirf ek site visit ke liye waqt nikala tha? ❤️

{{2}} at {{3}} sirf ek premium plot nahi...

Ek aisa address hai jahan memories, milestones aur generations ki stories banti hain.

{{4}}

Ho sakta hai site visit ke baad aap “No” bolkar laut aayein...

Ya ho sakta hai aap us jagah se milkar lautain jise ek din aapke bachche “Hamari Virasat” kahenge. ✨
```

**Buttons:** `Book Site Visit` · `Visit This Weekend`

---

## 9. `ssp_hot_virasat_plot_9`

**When:** Final re-engagement message before marking a lead inactive.
**Variables:** `{{1}}` first name · `{{2}}` sender name

```text
Hi {{1}},

Har family ki best story ek decision se shuru hoti hai. 💫

The Grand Virasat aapki family ke liye perfect ho sakta hai – lekin jab tak aake nahi dekhte, kaise pata chalega?

200 acres. 20 gardens. Sky Deck. 25 saal ki trusted legacy.

Is festive season, aapki family ka naya beginning ho sakta hai.

Happy Raksha Bandhan. Ek baar aake dekh lena. 🙏🌸

Sarthak Singapore Group
Build on Trust
```

**Buttons:** `Book Site Visit` · `Call Me`
**Sample values:** `Raj` · `Team Sarthak Singapore Group`

---

<a id="project-maharaja"></a>

# MAHARAJA — HOT LEADS: PLOTS

Use these **Marketing** templates for hot Maharaja plot leads. Variables: `{{1}}` first name, `{{2}}` project name, `{{3}}` plot size, `{{4}}` verified project/location update. Standard sample values: `Harshit` · `Singapore Maharaja` · `1000 sq.ft Plot` · `Selected residential plots are currently available for site visits.`

## 1. `ssp_hot_maharaja_plot_1`

**When:** First hot-lead follow-up before a site visit is booked.

```text
Hi {{1}}! 👋

Ghar dobara ban sakta hai...

Lekin location dobara nahi milti. 📍

Isi liye experienced buyers sabse pehle location choose karte hain...

Uske baad plot.

{{3}} at {{2}} Super Corridor ke prime location par hai — TCS, schools, colleges, hospitals aur daily conveniences ke kareeb.

{{4}}

Ek baar site visit kijiye...

Ho sakta hai aap sirf ek plot dekhne aayein,

Aur wahi location mil jaaye jise aap saalon tak “perfect decision” kahenge.
```

**Buttons:** `Book Site Visit` · `View Location`

---

## 2. `ssp_hot_maharaja_plot_2`

**When:** To highlight the value of a well-connected location.

```text
Hi {{1}}! 😊

Roz 1 ghanta traffic mein...

Ya family ke saath? ❤️

Kabhi kabhi ek achhi location sirf distance kam nahi karti...

Zindagi aasaan bana deti hai.

Office, schools, colleges, hospitals aur daily essentials ke kareeb hona matlab...

Kam travelling. Zyada family time.

{{3}} at {{2}} isi convenience ko dhyan mein rakhkar choose ki gayi location mein hai.

{{4}}

Ho sakta hai aapko sirf ek plot na dikhe...

Roz ka bachne wala waqt bhi dikh jaaye. ⏳
```

**Buttons:** `Book Site Visit` · `View Location`
**Sample update:** `Strategically located near Super Corridor, TCS, schools, colleges and hospitals.`

---

## 3. `ssp_hot_maharaja_plot_3`

**When:** To position the project in one of Indore's growing corridors.

```text
Hi {{1}}! 👋

Har sheher ek direction mein grow karta hai...

Aur future wahi likha jaata hai. 📍

Super Corridor aaj Indore ke sabse fast-growing corridors mein se ek hai.

Isi wajah se log yahan sirf plot nahi...

Apna future dekhte hain.

{{3}} at {{2}} ko ek baar personally dekhiye.

{{4}}

Ho sakta hai aaj aap sirf ek plot dekhne aayein...

Aur kal isi location ko apna best decision kahen. ✨
```

**Buttons:** `Book Site Visit` · `Know More`

---

## 4. `ssp_hot_maharaja_plot_4`

**When:** To position the project as a smart long-term decision.

```text
Hi {{1}}! 👋

Har successful investment ki ek common story hoti hai...

Log pehle kehte hain “mehenga hai”; baad mein kehte hain — “Kaash tab le liya hota.”

Super Corridor Indore ke fastest developing locations mein se ek hai.

Isi wajah se log yahan sirf plot nahi...

Future opportunities dekhte hain.

{{3}} at {{2}} ko ek baar khud dekh lijiye.

{{4}}

Ho sakta hai aaj aap sirf site visit karein...

Lekin wahi visit kal aapke sabse achhe decisions mein se ek ban jaaye.
```

**Buttons:** `Book Site Visit` · `Know More`

---

## 5. `ssp_hot_maharaja_plot_5`

**When:** To help a lead visualize building a family home.

```text
Hi {{1}}! ❤️

Har parent ek hi cheez chahta hai...

Bachchon ko ek achha environment mile.

Ek aisi jagah jahan schools paas ho, roads planned ho, campus secure ho aur har din family ko sukoon mile.

{{3}} at {{2}} isi tarah ke thoughtfully planned township ka hissa hai.

{{4}}

Ek baar site visit kijiye...

Ho sakta hai aap sirf plot na dekhein...

Balki woh jagah dekhein jahan aapke bachchon ka bachpan shuru ho sakta hai. 🏡
```

**Buttons:** `Book Site Visit` · `Explore Township`
**Sample update:** `Located in a secure township near schools, colleges, hospitals and Super Corridor.`

---

## 6. `ssp_hot_maharaja_plot_6`

**When:** To highlight location convenience for working professionals.

```text
Hi {{1}}! 👋

Office ke paas ghar banana sirf convenience nahi hota...

Roz ghar jaldi pahunchna bhi hota hai. ❤️

Traffic mein kam waqt...

Family ke saath zyada waqt.

Yahi ek achhi location ki asli value hoti hai.

{{3}} at {{2}} Super Corridor ke strategic location par hai, jahan se offices, schools, hospitals aur daily essentials aasani se accessible hain.

{{4}}

Ek baar site visit kijiye...

Ho sakta hai aap sirf ek plot na dekhein...

Balki ek aisi lifestyle dekhein jahan har shaam ghar jaldi pahunchna mumkin ho. 🏡
```

**Buttons:** `Book Site Visit` · `View Location`

---

## 7. `ssp_hot_maharaja_plot_7`

**When:** To highlight the value of a secure, planned township.

```text
Hi {{1}}! 😊

Apna ghar tabhi complete hota hai...

Jab uske aas-paas ka environment bhi secure ho. ❤️

Sirf plot lena hi kaafi nahi hota...

Yeh bhi zaroori hota hai ki aapki family ek planned aur safe township mein rahe.

{{3}} at {{2}} ek secured campus ka hissa hai jahan 24×7 security, entrance gate, concrete roads, landscape garden aur planned infrastructure aapko peace of mind dete hain.

{{4}}

Ho sakta hai aap sirf plot na dekhein...

Balki woh jagah dekhein jahan aap bina kisi tension ke apna ghar banana chahein. 🏡
```

**Buttons:** `Book Site Visit` · `Explore Township`

---

## 8. `ssp_hot_maharaja_plot_8`

**When:** To position the plot as a long-term family legacy.

```text
Hi {{1}}! ❤️

Kuch zameen sirf registry mein nahi...

Family history mein bhi likhi jaati hai.

Har generation ko koi yaadein, koi values aur kabhi kabhi ek apna ghar milta hai.

{{3}} at {{2}} sirf ek plot nahi...

Woh foundation ho sakta hai jahan aapki family ki agli generation apni kahani likhe.

{{4}}

Ek baar site visit zaroor kijiye...

Ho sakta hai aaj aap sirf ek plot dekhein...

Aur kal wahi aapki family ki sabse badi legacy ban jaaye. 🏡
```

**Buttons:** `Book Site Visit` · `Know More`

---

## 9. `ssp_hot_maharaja_plot_10`

**When:** Final hot-lead follow-up before marking the lead inactive.

```text
Hi {{1}}! ❤️

Bas ek chhota sa sawaal...

Agar 10 saal baad isi zameen par aapka apna ghar khada ho...

Subah balcony mein chai, shaam ko bachche garden mein khel rahe hon, aur har baar ghar lautte waqt dil se lage...

“Ye decision sach mein sahi tha.”

Toh kya aap khush honge ki aaj aapne sirf ek site visit ke liye waqt nikala tha?

{{3}} at {{2}} ko ek baar personally dekh lijiye.

{{4}}

Ho sakta hai visit ke baad aap “No” bolkar laut aayein...

Ya ho sakta hai aap us jagah se milkar lautain jahan aapki family ka agla chapter shuru hone wala ho. 🏡❤️
```

**Buttons:** `Book Site Visit` · `Visit This Weekend`

---

<a id="project-luxuria"></a>

# LUXURIA — HOT LEADS: RESIDENTIAL PLOTS (10 templates)

Use these **Marketing** templates for hot Luxuria residential-plot leads. Variables: `{{1}}` first name, `{{2}}` project name, `{{3}}` plot size, `{{4}}` verified availability/township update. Standard sample values: `Harshit` · `Singapore Luxuria` · `1000 sq.ft Plot` · `Selected residential plots are currently available for site visits.`

## 1. `ssp_hot_luxuria_plot_1`

```text
Hi {{1}}! 👋

Har ghar ki kahaani...

Ek khaali zameen se hi shuru hoti hai. 🏡❤️

Aaj jo {{3}} plot at {{2}} hai...

Kal wahi aapke sapno ka ghar, aapke bachchon ka bachpan aur aapki family ka permanent address ban sakta hai.

{{4}}

Photos sirf plot dikhayengi...

Lekin site visit par aap apna future imagine kar paayenge.

Ek baar aakar dekhiye...

Ho sakta hai aaj aap sirf ek plot dekhne aayein,

Aur kal isi jagah apne ghar ka sapna dekhna shuru kar dein. ✨
```

**Buttons:** `Book Site Visit` · `Know More`

---

## 2. `ssp_hot_luxuria_plot_2`

```text
Hi {{1}}! 👋

Builder apartment de sakta hai...

Lekin sapno ka ghar sirf aap bana sakte hain. 🏡

Yahi sabse badi khubsurti hai ek plot ki.

Na fixed layout...
Na compromise...
Na kisi aur ki planning.

{{3}} at {{2}} aapko woh freedom deta hai jahan har deewar, har room aur har sapna aapki marzi se tayyar hoga.

{{4}}

Ek baar site visit kijiye...

Ho sakta hai aapko sirf ek plot na dikhe...

Balki woh jagah dikhe jahan aap apni life ka sabse bada sapna bana sakte hain. ✨
```

**Buttons:** `Book Site Visit` · `View Plots`

---

## 3. `ssp_hot_luxuria_plot_3`

```text
Hi {{1}}! 🏡

Ek din...

Isi zameen par aapke ghar ka gate hoga.

Aur us gate par...

Aapke naam ki nameplate. ❤️

Har shaam office se ghar lautte waqt ek hi feeling hogi...

“Ye ghar mera hai.”

{{3}} at {{2}} sirf ek plot nahi...

Woh jagah ho sakti hai jahan aapki family ka agla chapter shuru ho.

{{4}}

Ek baar site visit kijiye...

Ho sakta hai aaj aap sirf plot dekhne aayein,

Aur kal isi jagah apna ghar imagine karne lagen. ✨
```

**Buttons:** `Book Site Visit` · `View Plots`

---

## 4. `ssp_hot_luxuria_plot_4`

```text
Hi {{1}}! 👋

Aaj ye sirf ek plot hai...

Kal ye aapka address hoga. 🏡

Aur sirf address hi nahi...

Yahin pehli Diwali hogi...
Yahin bachchon ki cycle chalegi...
Yahin family ke saath countless memories banengi.

{{3}} at {{2}} sirf zameen ka tukda nahi...

Ek aisi jagah hai jahan aap apni marzi se apni duniya bana sakte hain.

{{4}}

Ek baar site visit zaroor kijiye...

Ho sakta hai aaj aap sirf plot dekhne aayein,

Aur kal isi jagah apna future dekhne lagen. ❤️
```

**Buttons:** `Book Site Visit` · `View Plots`

---

## 5. `ssp_hot_luxuria_plot_5`

```text
Hi {{1}}! ❤️

Har Indian family ka ek sapna hota hai...

“Apni Zameen.”

Ek aisi jagah jahan kisi aur ke rules nahi,

Sirf aapke sapne hote hain.

{{3}} at {{2}} aapko wahi shuruaat deta hai.

Aaj ek plot...
Kal aapka apna ghar...
Aur saalon tak aapki family ki pehchaan.

{{4}}

Ek baar site visit kijiye...

Ho sakta hai aapko sirf ek plot na dikhe...

Balki woh jagah dikhe jise aap saalon se “Apni Zameen” kehna chahte the. 🏡
```

**Buttons:** `Book Site Visit` · `Know More`

---

## 6. `ssp_hot_luxuria_plot_6`

```text
Hi {{1}}! 😊

Ghar sirf sundar hona zaroori nahi...

Sukoon wala bhi hona chahiye. ❤️

Isiliye ghar banane se pehle us jagah ka sahi hona aur bhi zaroori hota hai.

{{3}} at {{2}} ek planned gated township ka hissa hai...

Jahan secured campus, 24×7 security, wide concrete roads, gardens aur planned infrastructure ke saath ek peaceful environment milta hai.

{{4}}

Ek baar site visit kijiye...

Ho sakta hai aap sirf plot na dekhein...

Balki woh jagah dekhein jahan aap bina kisi tension ke apni family ka future imagine kar sakein.
```

**Buttons:** `Book Site Visit` · `Explore Township`

---

## 7. `ssp_hot_luxuria_plot_7`

```text
Hi {{1}}! 👋

Sabse mehenga plot woh nahi hota jo aaj mil raha hai...

Sabse mehenga woh hota hai jiske baare mein baad mein log kehte hain...

“Kaash tab le liya hota.”

Har achha decision usi din perfect nahi lagta...

Lekin waqt ke saath uski value samajh aati hai.

{{3}} at {{2}} ko ek baar personally dekhiye.

{{4}}

Aaj booking lena zaroori nahi...

Lekin ek site visit aaj hi aapko clarity de sakti hai.
```

**Buttons:** `Book Site Visit` · `Know More`

---

## 8. `ssp_hot_luxuria_plot_8`

```text
Hi {{1}}! 👋

Kuch decisions sirf aaj ke liye nahi hote...

Woh agli generation ke liye bhi hote hain. ❤️

Aaj jo {{3}} plot at {{2}} aap dekhne aa sakte hain...

Kal wahi aapki family ka permanent address ho sakta hai.

Saalon baad, shayad aapke bachche garv se kahen,

“Yahi hamara ghar hai.”

{{4}}

Ek site visit se shuruaat kijiye...

Ho sakta hai aaj aap sirf ek plot dekhein,

Aur kal usi jagah apni family ki legacy khadi karein. 🏡
```

**Buttons:** `Book Site Visit` · `Know More`

---

## 9. `ssp_hot_luxuria_plot_9`

```text
Hi {{1}}! 👋

Har sapne ki shuruaat ek chhote se step se hoti hai.

Agar aap waise bhi apna plot ya future home plan kar rahe hain...

Toh {{3}} at {{2}} ko ek baar personally dekhna banta hai.

{{4}}

Achhe decisions jaldi nahi liye jaate...

Lekin sahi waqt par zaroor liye jaate hain.

Ho sakta hai aap aaj booking na karein...

Lekin ek site visit aaj hi aapko complete clarity de sakti hai.

Kya main aapke liye ek convenient site visit schedule kar doon?
```

**Buttons:** `Book Site Visit` · `Check Availability`

---

## 10. `ssp_hot_luxuria_plot_10`

```text
Hi {{1}}! ❤️

Bas ek chhota sa sawaal...

Agar 15 saal baad isi zameen par aapka apna ghar khada ho...

Subah balcony mein chai...
Shaam ko bachche ghar ke bahar khel rahe hon...
Aur gate par aapke family naam ki nameplate lagi ho...

Toh kya aap khush honge ki aaj aapne sirf ek site visit ke liye waqt nikala tha?

{{3}} at {{2}} ko ek baar personally dekh lijiye.

{{4}}

Ho sakta hai visit ke baad aap “No” bolkar laut aayein...

Ya ho sakta hai aap us jagah se milkar lautain jahan ek din aapki poori family ki kahaani likhi jaayegi. 🏡❤️
```

**Buttons:** `Book Site Visit` · `Visit This Weekend`

---

<a id="project-marina"></a>

# MARINA — HOT LEADS: COMMERCIAL & RESIDENTIAL (20 templates)

## Commercial showrooms

### Runtime image-header mapping

Pass the corresponding value below as Interakt `template.headerValues[0]`. These are static, public Supabase Storage assets; no image URL is a body variable.

| Template | `headerValues[0]` |
|---|---|
| `ssp_hot_marina_commercial_1` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/marina_1.png` |
| `ssp_hot_marina_commercial_2` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/marina_2.png` |
| `ssp_hot_marina_commercial_3` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/marina_3.png` |
| `ssp_hot_marina_commercial_4` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/marina_4.png` |
| `ssp_hot_marina_commercial_5` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/marina_5.png` |
| `ssp_hot_marina_commercial_6` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/marina_6.png` |
| `ssp_hot_marina_commercial_7` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/marina_7.png` |
| `ssp_hot_marina_commercial_8` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/marina_8.png` |
| `ssp_hot_marina_commercial_9` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/marina_9.png` |
| `ssp_hot_marina_commercial_10` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/marina_10.png` |

### 1. `ssp_hot_marina_commercial_1`

```text
Hi {{1}},

Har business roz naye customers nahi dhoondta...

Kuch businesses ke customers roz unke paas aate hain.

Yahi soch {{2}} ke commercial showrooms ko alag banati hai.

Premium residential community ke beech mein located {{3}} sirf ek showroom nahi...

Balki un families tak pahunchne ka mauka hai jo roz isi area ka hissa hongi.

{{4}}

Ek baar site visit kijiye...

Ho sakta hai yahi woh location ho jahan se aapka business har din naye opportunities create kare.
```

**When:** Hot commercial lead; showroom enquiry, no site visit.
**Variables:** `{{1}}` First Name · `{{2}}` Project Name · `{{3}}` Showroom Type · `{{4}}` Project Highlight
**Buttons:** `Book Site Visit` · `Know More`

### 2. `ssp_hot_marina_commercial_2`

```text
Hi {{1}},

Har business festival ka wait nahi karta...

Kuch businesses har subah se hi shuru ho jaate hain.

Morning coffee...
Medicines...
Salon...
Daily essentials...

Ye sab zaruratein roz ki life ka hissa hoti hain.

{{3}} at {{2}} ek premium residential community ke beech aisi everyday demand ka hissa ban sakta hai.

{{4}}

Ek site visit ke baad aap khud samajh paayenge ki yeh location aapke business ke liye kitni practical ho sakti hai.
```

**When:** After the initial follow-up; daily business potential.
### COPY → Meta sample values

*{{1}}* ⁠ Harshit ⁠

*{{2}}* ⁠ Premium Ground Floor Showroom ⁠

*{{3}}* ⁠ Singapore Marina ⁠

*{{4}}* ⁠ Designed to serve the everyday lifestyle needs of a premium residential community. ⁠

**Buttons:** `Book Site Visit` · `View Showrooms`

### 3. `ssp_hot_marina_commercial_3`

```text
Hi {{1}},

Ek baar aane wale customers se business chalta hai...

Lekin baar-baar lautne wale customers business ko grow karte hain.

Isi liye smart businesses sirf bheed nahi...

Relationships bhi choose karte hain.

{{3}} at {{2}} ek premium residential community ka hissa hai, jahan roz ki zaruratein aur roz ka interaction business ko naturally grow karne mein madad kar sakta hai.

{{4}}

Ek site visit kijiye...

Ho sakta hai yahin se aapke business aur customers ke beech ek long-term connection shuru ho.
```

**When:** Highlighting repeat-customer potential.
**Variables:** `{{1}}` First Name · `{{2}}` Project Name · `{{3}}` Showroom Type · `{{4}}` Project Highlight
**Buttons:** `Book Site Visit` · `Know More`

### 4. `ssp_hot_marina_commercial_4`

```text
Hi {{1}},

Har customer ek jaisa nahi hota...

Aur har location bhi ek jaisi nahi hoti.

Kuch locations sirf footfall deti hain...

Aur kuch locations premium customers.

{{2}} at {{3}} ek premium residential community ke beech planned hai, jahan quality lifestyle aur everyday convenience ek saath milte hain.

{{4}}

Sahi business ke liye sahi customer tak pahunchna utna hi zaroori hai jitna sahi product banana.

Ek baar site visit kijiye...

Ho sakta hai yehi location aapke business ka perfect match ho.
```

**When:** Positioning the showroom for premium customers.

### COPY → Meta sample values

*{{1}}* ⁠ Harshit ⁠

*{{2}}* ⁠ Premium Ground Floor Showroom ⁠

*{{3}}* ⁠ Singapore Marina ⁠

*{{4}}* ⁠ Commercial showrooms are thoughtfully integrated within a premium residential development. ⁠

**Buttons:** `Book Site Visit` · `Know More`

### 5. `ssp_hot_marina_commercial_5`

```text
Hi {{1}},

Business mein ek simple rule hai...

Jitna aasaan customer ke liye aana hota hai, utna aasaan business ke liye grow karna hota hai.

Isi liye ground floor commercial spaces hamesha alag value create karte hain.

Na extra search...
Na unnecessary effort...

Sirf easy access aur better visibility.

{{2}} at {{3}} bhi isi convenience ko dhyan mein rakhkar planned hai.

{{4}}

Ek site visit ke baad aap khud feel kar paayenge ki location aapke business ke liye kitni practical ho sakti hai.
```

**When:** Highlighting the advantage of a ground-floor showroom.
**Variables:** `{{1}}` First Name · `{{2}}` Project Name · `{{3}}` Showroom Type · `{{4}}` Project Highlight
**Buttons:** `Book Site Visit` · `View Showroom`

### 6. `ssp_hot_marina_commercial_6`

```text
Hi {{1}},

Sabse successful businesses woh nahi hote jo sirf products bechte hain...

Woh hote hain jo logon ki daily life ka hissa ban jaate hain.

Morning coffee...
Evening salon visit...
Daily medicines...
Quick groceries...

Roz ki aadatein hoti hain.

Isi liye {{2}} at {{3}} ek aisi opportunity ho sakti hai jahan aapka business residents ki everyday lifestyle ka hissa ban sake.

{{4}}

Ek baar site visit kijiye...

Ho sakta hai yahi woh location ho jahan customers sirf ek baar nahi, baar-baar laut kar aayein.
```

**When:** Positioning the showroom as part of residents’ daily lifestyle.
**Variables:** `{{1}}` First Name · `{{2}}` Project Name · `{{3}}` Showroom Type · `{{4}}` Project Highlight
**Buttons:** `Book Site Visit` · `Know More`

### 7. `ssp_hot_marina_commercial_7`

```text
Hi {{1}},

Har business owner ke paas 24 ghante hi hote hain...

Lekin har location un 24 ghanton ki value nahi badha pati.

Jab customers ke liye aana easy ho...

Toh business naturally yaad bhi rehta hai.

Isi liye smart entrepreneurs sirf showroom nahi...

Convenience choose karte hain.

{{3}} at {{2}} ek aisi location par planned hai jahan accessibility aur everyday convenience business ko ek practical advantage deti hai.

{{4}}

Ek baar site visit kijiye...

Ho sakta hai aapko wahi business address mil jaaye jo aap dhoond rahe the.
```

**When:** Highlighting convenience and accessibility.

### COPY → Meta sample values

*{{1}}* ⁠ Harshit ⁠

*{{2}}* ⁠ Premium Ground Floor Showroom ⁠

*{{3}}* ⁠ Singapore Marina ⁠

*{{4}}* ⁠ Strategically located near Bombay Hospital, Radisson Square and other key city landmarks. ⁠

**Buttons:** `Book Site Visit` · `View Location`

### 8. `ssp_hot_marina_commercial_8`

```text
Hi {{1}},

Har business sirf profit ke liye nahi banaya jaata...

Kuch businesses apni pehchaan banane ke liye bhi hote hain.

Ek achha product customers ko attract karta hai...

Lekin ek achha business address unke dimaag mein reh jaata hai.

{{3}} at {{2}} sirf ek showroom nahi...

Balki ek aisi jagah ho sakti hai jahan se aapke brand ki pehchaan shuru ho.

{{4}}

Ek baar site visit kijiye...

Ho sakta hai aap sirf ek showroom nahi, apne brand ka future address dekhne aa rahe hon.
```

**When:** Positioning the showroom as a premium business address.
### COPY → Meta sample values

*{{1}}* ⁠ Harshit ⁠

*{{2}}* ⁠ Premium Ground Floor Showroom ⁠
Singapore Marina
*{{3}}* ⁠ Singapore Marina ⁠

*{{4}}* ⁠ Designed to offer businesses a premium presence within a well-planned residential development. ⁠
**Buttons:** `Book Site Visit` · `Know More`

### 9. `ssp_hot_marina_commercial_9`

```text
Hi {{1}},

Har successful business decision ki ek timing hoti hai...

Aur sahi opportunities ko pehchaanne wale log unhe pehle dekhte hain, baad mein decide karte hain.

Agar aap {{2}} at {{3}} ko seriously consider kar rahe hain...

Toh ye sahi waqt hai project ko personally experience karne ka.

{{4}}

Achhe decisions jaldi nahi liye jaate...

Lekin ek site visit aaj hi aapko clarity de sakti hai.

Kya main aapke liye ek convenient site visit reserve kar doon?
```

**When:** Launch benefits or preferred showroom selections are available.
### COPY → Meta sample values

*{{1}}* ⁠ Harshit ⁠

*{{2}}* ⁠ Premium Ground Floor Showroom ⁠

*{{3}}* ⁠ Singapore Marina ⁠

*{{4}}* ⁠ Current launch benefits are available on selected commercial units. ⁠

**Buttons:** `Reserve My Visit` · `Know More`

### 10. `ssp_hot_marina_commercial_10`

```text
Hi {{1}},

Bas ek chhota sa sawaal...

Agar 5 saal baad isi location par kisi aur brand ka showroom bahut achha kar raha ho...

Toh kya aap khush honge ki aaj aapne is opportunity ko dekhna zaroori samjha ho?

Business mein har opportunity sahi nahi hoti...

Lekin har achhi opportunity ko evaluate zaroor karna chahiye.

{{2}} at {{3}} ko ek baar personally dekh lijiye.

{{4}}

Ho sakta hai visit ke baad aap “No” bolkar laut aayein...

Ya ho sakta hai aap apne business ke next address ke saath laut aayein.
```

**When:** Final commercial follow-up before marking inactive.

### COPY → Meta sample values

*{{1}}* ⁠ Harshit ⁠

*{{2}}* ⁠ Premium Ground Floor Showroom ⁠

*{{3}}* ⁠ Singapore Marina ⁠

*{{4}}* ⁠ Selected commercial showrooms are currently available for site visits. ⁠

**Buttons:** `Book Site Visit` · `Call Me`

## Residential residences

### Runtime image-header mapping

Pass the corresponding value below as Interakt `template.headerValues[0]`. These are static, public Supabase Storage assets; no image URL is a body variable.

| Template | `headerValues[0]` |
|---|---|
| `ssp_hot_marina_residential_1` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/marina_r1.png` |
| `ssp_hot_marina_residential_2` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/marina_r2.png` |
| `ssp_hot_marina_residential_3` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/marina_r3.png` |
| `ssp_hot_marina_residential_4` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/marina_r4.png` |
| `ssp_hot_marina_residential_5` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/marina_r5.png` |
| `ssp_hot_marina_residential_6` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/marina_r6.png` |
| `ssp_hot_marina_residential_7` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/marina_r7.png` |
| `ssp_hot_marina_residential_8` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/marina_r8.png` |
| `ssp_hot_marina_residential_9` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/marina_r9.png` |
| `ssp_hot_marina_residential_10` | `https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/marina_r10.png` |

### 1. `ssp_hot_marina_residential_1`

```text
Hi {{1}} 👋

Aapki life upgrade ho gayi... kya aapka address bhi hua?

{{2}} at {{3}} sirf ek bigger home nahi...

Ek better everyday life ke liye designed hai.

Rooftop lifestyle, pool, gym, mini theatre, kids spaces aur peaceful ambience — sab ek hi address par.

{{4}}

Photos apartment dikha sakti hain...

Lekin lifestyle sirf site par feel hoti hai.

Ek baar family ke saath visit kijiye...

Ho sakta hai aap sirf naya ghar nahi, apni next lifestyle upgrade dekh kar lautain. ✨
```

**When:** First hot residential follow-up; no site visit.
**Variables:** `{{1}}` First Name · `{{2}}` Project Name · `{{3}}` Apartment Type · `{{4}}` Availability / Project Update
**Buttons:** `Book Site Visit` · `Explore Lifestyle`

### 2. `ssp_hot_marina_residential_2`

```text
Hi {{1}} 👋

Mehnat sirf bank balance badhane ke liye nahi hoti...

Kabhi kabhi apni lifestyle upgrade karne ke liye bhi hoti hai.

{{3}} at {{2}} sirf ek apartment nahi...

Balki ek aisa address hai jo aapki mehnat aur achievements ko suit karta hai.

{{4}}

Ek baar site visit kijiye...

Ho sakta hai aapko lage ki “Haan... ab ghar bhi waise hi hona chahiye.”
```

**When:** Positioning the home as a reward for success.

### COPY → Meta sample values

*{{1}}* ⁠ Harshit ⁠

*{{2}}* ⁠ 3 BHK Premium Residence ⁠

*{{3}}* ⁠ Singapore Marina ⁠

*{{4}}* ⁠ Selected premium residences are currently available for site visits. ⁠
**Buttons:** `Book Site Visit` · `Know More`

### 3. `ssp_hot_marina_residential_3`

```text
Hi {{1}} 👋

Kabhi socha hai...

Agar har shaam ghar lautkar vacation jaisa feel ho toh? 🌅

Subah balcony ki fresh hawa...
Shaam rooftop par walk...
Weekend pool ya mini theatre...

Aur har din ek peaceful environment.

{{3}} at {{2}} isi lifestyle ko dhyan mein rakhkar design ki gayi hai.

{{4}}

Photos sirf apartment dikhayengi...

Lekin us feeling ko sirf site visit par experience kiya ja sakta hai.

Ek baar family ke saath visit zaroor kijiye...

Ho sakta hai aapko lage, “Yahi toh life chahiye thi.” ✨
```

**When:** Helping the lead visualise daily life at Marina.

### COPY → Meta sample values

*{{1}}* ⁠ Harshit ⁠

*{{2}}* ⁠ 3 BHK Premium Residence ⁠

*{{3}}* ⁠ Singapore Marina ⁠

*{{4}}* ⁠ Selected premium residences are currently available for site visits.
**Buttons:** `Book Site Visit` · `Experience Marina`

### 4. `ssp_hot_marina_residential_4`

```text
Hi {{1}} 👋

Aaj kal luxury sirf bada ghar nahi...

Roz bachne wala waqt bhi hota hai. ⏳

Office se ghar...
Hospital...
School...
Daily essentials...

Jab sab kuch paas ho, toh zindagi thodi aur aasan lagti hai.

{{2}} at {{3}} isi convenience aur comfort ko dhyan mein rakhkar choose ki gayi location par hai.

{{4}}

Ek baar site visit kijiye...

Ho sakta hai aapko sirf naya ghar nahi, roz ke 1–2 ghante wapas mil jaayein. ✨
```

**When:** Highlighting location and time saved.

### COPY → Meta sample values

*{{1}}* ⁠ Harshit ⁠

*{{2}}* ⁠ 3 BHK Premium Residence ⁠

*{{3}}* ⁠ Singapore Marina ⁠

*{{4}}* ⁠ Located in Mahalaxmi Nagar, less than 1 km from Bombay Hospital with excellent city connectivity. ⁠

**Buttons:** `Book Site Visit` · `View Location`

### 5. `ssp_hot_marina_residential_5`

```text
Hi {{1}} 👋

Weekend ka plan?

Lift ka button “Terrace” dabaiye. 😉

Morning jogging...
Kids play area...
Open gym...
Evening gazebo...
Movie under the sky...

Kabhi kabhi best weekends city ke bahar nahi...

Apni society ke andar milte hain.

{{3}} at {{2}} isi lifestyle ke liye thoughtfully designed hai.

{{4}}

Ek site visit ke baad aap samajh jaayenge...

Ye sirf apartment nahi, weekend destination bhi hai. ✨
```

**When:** Showcasing Marina’s premium rooftop lifestyle.

### COPY → Meta sample values

*{{1}}* ⁠ Harshit ⁠

*{{2}}* ⁠ 3 BHK Premium Residence ⁠

*{{3}}* ⁠ Singapore Marina ⁠

*{{4}}* ⁠ Experience rooftop lifestyle with jogging track, open gym, amphitheatre, gazebo and recreational spaces. ⁠

**Buttons:** `Book Site Visit` · `Explore Lifestyle`

### 6. `ssp_hot_marina_residential_6`

```text
Hi {{1}} 👋

Ek ghar...

Lekin har family member ki apni favourite jagah. ❤️

👦 Bachchon ke liye play area.
🏃 Aapke liye gym aur jogging track.
☕ Parents ke liye shaam ki sukoon bhari baithak.
🎬 Aur poori family ke liye weekends full of fun.

{{2}} at {{3}} sirf ek home nahi...

Har generation ke liye ek complete lifestyle hai.

{{4}}

Ek baar family ke saath site visit zaroor kijiye...

Ho sakta hai decision aap na lein...

Aapki family le le. 😊
```

**When:** Helping the lead visualise something for every family member.
**Variables:** `{{1}}` First Name · `{{2}}` Project Name · `{{3}}` Apartment Type · `{{4}}` Lifestyle Highlight
**Buttons:** `Book Family Visit` · `Know More`

### 7. `ssp_hot_marina_residential_7`

```text
Hi {{1}} 👋

Aaj ki duniya ki sabse badi luxury pata hai kya?

Sukoon. ❤️

Ek aisa ghar...

Jahan office ki tension gate ke bahar reh jaaye.

Jahan bachchon ki hasi sunai de...

Aur shaam ki chai sach mein relaxing lage.

{{2}} at {{3}} sirf spacious apartments nahi...

Ek peaceful lifestyle offer karta hai.

{{4}}

Ek baar site visit kijiye...

Ho sakta hai aap apartment dekhne aayein aur sukoon feel karke lautain.
```

**When:** Positioning peace as the ultimate luxury.

### COPY → Meta sample values

*{{1}}* ⁠ Harshit ⁠

*{{2}}* ⁠ 3 BHK Premium Residence ⁠

*{{3}}* ⁠ Singapore Marina ⁠

*{{4}}* ⁠ Designed with a focus on comfort, peaceful living and premium lifestyle amenities. ⁠

**Buttons:** `Book Site Visit` · `Experience Marina`

### 8. `ssp_hot_marina_residential_8`

```text
Hi {{1}} 👋

Kuch addresses sirf location batate hain...

Aur kuch aapki lifestyle. ✨

Har baar jab koi aapse pooche, “Aap kahan rehte hain?”

Toh jawab sirf ek location ka nahi...

Aapki life choices ka bhi hota hai.

{{2}} at {{3}} ek premium lifestyle ko dhyan mein rakhkar design ki gayi hai.

{{4}}

Ek baar site visit zaroor kijiye...

Ho sakta hai aap sirf ek apartment nahi, apna next proud address dekhne aa rahe hon.
```

**When:** Positioning Marina as a premium lifestyle address.

### COPY → Meta sample values

*{{1}}* ⁠ Harshit ⁠

*{{2}}* ⁠ 3 BHK Premium Residence ⁠

*{{3}}* `Singapore Marina’

*{{4}}* ⁠ Selected premium residences are currently available for site visits. ⁠

**Buttons:** `Book Site Visit` · `View Residences`

### 9. `ssp_hot_marina_residential_9`

```text
Hi {{1}} 👋

Agar aap apne family ke liye ek better home consider kar rahe hain...

Toh use dekhne ka best time aaj hi hai.

Achhe decisions jaldi nahi liye jaate...

Lekin time par zaroor liye jaate hain.

{{2}} at {{3}} ko personally experience kijiye aur dekhiye ki kya ye wahi home hai jise aap aur aapki family dhoond rahe hain.

{{4}}

Ho sakta hai aap aaj booking na karein...

Lekin ek site visit aaj hi aapko complete clarity de sakti hai.

Kya main aapke liye ek convenient site visit schedule kar doon?
```

**When:** Preferred residences or launch benefits are available.

### COPY → Meta sample values

*{{1}}* ⁠ Harshit ⁠

*{{2}}* ⁠ 3 BHK Premium Residence ⁠

*{{3}}* ⁠ Singapore Marina ⁠

*{{4}}* ⁠ Selected premium residences and current launch benefits are available for eligible bookings. ⁠

**Buttons:** `Book Site Visit` · `Check Availability`

### 10. `ssp_hot_marina_residential_10`

```text
Hi {{1}} 👋

Bas ek chhota sa sawaal...

Agar 10 saal baad aapke bachche kisi se kahen...

“Mera bachpan {{2}} mein guzra tha...” ❤️

Toh kya woh yaad sirf ek flat ki hogi...

Ya har shaam ki family walk, weekend ki masti, pool ki excitement, aur ghar lautne ki khushi ki bhi hogi?

Kabhi kabhi hum ghar nahi khareedte.

Hum apni family ki agli 20 saal ki memories choose karte hain.

{{2}} at {{3}} ko ek baar personally dekh lijiye.

{{4}}

Ho sakta hai visit ke baad aap “No” bolkar laut aayein.

Ya ho sakta hai aap us ghar se milkar lautain jise aapki family saalon tak “Home” kahegi. ❤️
```

**When:** Final residential follow-up before marking inactive.

### COPY → Meta sample values

*{{1}}* ⁠ Harshit ⁠

*{{2}}* ⁠ 3 BHK Premium Residence ⁠

*{{3}}* ⁠ Singapore Marina ⁠

*{{4}}* ⁠ Selected premium residences are currently available for site visits. ⁠

**Buttons:** `Book Site Visit` · `Visit with Family`

---

# RIYASAT MAHAL — HOT LEADS: PLOTS (10 templates)

Use these Marketing templates for Riyasat Mahal leads who have not booked a site visit. Variables are defined per template below.

## 1. `ssp_hot_riyasat_1` — The Royal Home

```text
Hi {{1}} 👋

Ghar sirf ek address nahi hota...

Woh aapke family ki pehchaan hota hai.

{{2}} ko isi thought ke saath royal lifestyle aur peaceful living ke liye design kiya gaya hai.

Beautiful landscapes.
Secured campus.
24×7 security.
Aur woh feeling — “yeh mera hai.”

Ek baar khud dekhne aaiye.

{{3}}

Kya main aapka site visit schedule kar doon?
```

**When:** Interested lead; no site visit.
**Variables:** `{{1}}` First Name · `{{2}}` Project Name · `{{3}}` Visit Availability
**Buttons:** `Book Site Visit` · `Explore Township`
**Sample values:** `Harshit` · `The Grand Riyasat Mahal` · `Site visits available this week`

## 2. `ssp_hot_riyasat_2` — For the Family

```text
Hi {{1}} 👋

Ek din aapke bachche poochhenge...

“Papa, humara ghar kahan hai?”

Aap chahenge na, jawab sirf ek address na ho...

Ek aisi jagah ho jise dekhkar aapko khud proud feel ho.

{{2}} mein landscaped gardens, secured campus aur peaceful surroundings usi future ko dhyaan mein rakhkar plan kiye gaye hain.

Ek baar family ke saath dekh lijiye.

{{3}}

Reply VISIT.
```

**When:** Family-oriented lead.
**Variables:** `{{1}}` First Name · `{{2}}` Project Name · `{{3}}` Visit Availability
**Buttons:** `Book Family Visit` · `Know More`

## 3. `ssp_hot_riyasat_3` — Peace After the City

```text
Hi {{1}} 👋

City life mein sab kuch mil jaata hai...

Bas kabhi-kabhi sukoon nahi milta.

Imagine coming home to landscaped gardens, open surroundings and a secured campus...

Jahan ghar sirf rehne ki jagah nahi, relax karne ki jagah ho.

{{2}} ko ek baar evening mein experience kijiye.

Shayad brochure se zyada feel aapko wahan mile.

{{3}}
```

**When:** Lifestyle / residential-living interest.
**Variables:** `{{1}}` First Name · `{{2}}` Project Name · `{{3}}` Visit Availability
**Buttons:** `Book Visit` · `View Location`

## 4. `ssp_hot_riyasat_4` — The Address

```text
Hi {{1}} 👋

Kabhi-kabhi life ko upgrade karne ke liye ghar badalne ki zarurat nahi hoti...

Bas address sahi hona chahiye.

{{2}} is positioned near TCS Square on the Super Corridor, with schools, colleges, hospitals and offices nearby.

Location map par dekhna easy hai...

Lekin location ko feel karna site par hi possible hai.

Ek baar visit kijiye.
```

**When:** Lead evaluating location.
**Variables:** `{{1}}` First Name · `{{2}}` Project Name
**Buttons:** `Book Site Visit` · `View Location`

## 5. `ssp_hot_riyasat_5` — Proud Moment

```text
Hi {{1}} 👋

Kuch cheezein hum zaroorat ke liye lete hain...

Aur kuch cheezein apne sapne ko sach karne ke liye.

Ek beautiful entrance.
Royal architecture.
Landscaped surroundings.
Aur ek address jise dekhkar family ko keh sakein —

“Yeh humne banaya hai.”

{{2}} ko ek baar khud experience kijiye.

{{3}}

Maybe this is the moment you've been waiting for.
```

**When:** Aspirational lifestyle interest.
**Variables:** `{{1}}` First Name · `{{2}}` Project Name · `{{3}}` Visit Availability
**Buttons:** `Book My Visit` · `Explore Riyasat`

## 6. `ssp_hot_riyasat_6` — Security & Peace of Mind

```text
Hi {{1}} 👋

Luxury achhi lagti hai...

Lekin family ke liye peace of mind usse bhi zyada important hai.

{{2}} offers a secured campus, 24×7 security, entrance gate and planned surroundings.

Taaki aapka focus sirf unke khush rehne par ho.

Ek baar site par aakar khud experience kijiye.
```

**When:** Family lead.
**Variables:** `{{1}}` First Name · `{{2}}` Project Name
**Buttons:** `Book Visit` · `Know More`

## 7. `ssp_hot_riyasat_7` — Your Own Piece of Land

```text
Hi {{1}} 👋

Apna ghar banana...

Sirf ghar khareedna nahi hota.

It means choosing your land, your space, your surroundings and eventually... your own story.

{{2}} mein multiple plot sizes available hain, depending on your requirement.

{{3}}

Ek baar layout ko site par khud dekhiye.

Phir imagine kijiye — aapka ghar exactly yahan.
```

**When:** Plot-ownership interest.
**Variables:** `{{1}}` First Name · `{{2}}` Project Name · `{{3}}` Plot Options
**Buttons:** `View Plot Options` · `Book Site Visit`

## 8. `ssp_hot_riyasat_8` — Investment Without Losing the Emotion

```text
Hi {{1}} 👋

Smart investment sirf numbers dekhkar nahi hoti...

Location ko samajhna bhi zaroori hota hai.

{{2}} — near TCS Square, Super Corridor, Indore.

Aap property ko sirf aaj ke liye dekh sakte hain...

Ya phir soch sakte hain, “5–10 saal baad yeh location kahan hogi?”

Ek site visit karke potential ko khud samajhiye.

{{3}}
```

**When:** Investment interest.
**Variables:** `{{1}}` First Name · `{{2}}` Project Name · `{{3}}` Location / Investment Highlight
**Buttons:** `Book Site Visit` · `Investment Details`

## 9. `ssp_hot_riyasat_9` — Don't Decide From the Brochure

```text
Hi {{1}} 👋

Brochure mein {{2}} beautiful lagta hai...

Lekin actual experience uska impact alag hota hai.

Gate se entry.
Landscape gardens.
Roads.
Open surroundings.
Poora township ek saath.

Aapko sirf photos nahi dekhne...

Aapko imagine karna hai ki aapki life yahan kaisi hogi.

{{3}}

20 minutes ke liye site visit kar lein?
```

**When:** Lead saw brochure/material but has not visited.
**Variables:** `{{1}}` First Name · `{{2}}` Project Name · `{{3}}` Visit Availability
**Buttons:** `Yes, Visit Me` · `View Location`

## 10. `ssp_hot_riyasat_10` — The Final Hot Lead Push

```text
Hi {{1}} 👋

Aap {{2}} ko seriously consider kar rahe hain...

Toh ek kaam zaroor kijiye.

Decision lene se pehle ek baar wahan khud khade ho jaiye.

Dekhiye — kya location aapko suit karti hai?
Kya surroundings aapke family ke liye right hain?
Kya aap khud ko yahan imagine kar paate hain?

Agar answer “yes” hai...

Shayad aapko apni jagah mil gayi.

{{3}}

Shall I reserve your visit?
```

**When:** Final high-intent follow-up before lower-priority nurture.
**Variables:** `{{1}}` First Name · `{{2}}` Project Name · `{{3}}` Visit Availability
**Buttons:** `Book My Visit` · `Talk to Advisor`

---

# PART A — WELCOME (2 messages)

Vaani always sends **two WhatsApp bubbles** on first touch:

1. Brand intro + **per-project** YouTube link (`Send Intro Video Link`)
2. Property-specific message (`Send WhatsApp to Lead`)

---

## Meta instant lead form — REQUIRED templates

Leads from **Meta Lead Ads** (`source: meta_lead_form`) have **never messaged your WhatsApp**. Interakt/Meta will **reject** session text (`type: Text`) with *"Customer has not messaged within last 24 hours"*.

You **must** create and approve **both** templates before running lead-form ads:

| Order | Template | What Vaani sends |
|-------|----------|------------------|
| 1st bubble | `ssp_lead_intro_1` | Namaste + brand line + `{{1}}` YouTube URL on its own line, then 🎥 on next line |
| 2nd bubble | `ssp_lead_intro_2` | Hi name + `{{2}}` project pitch + `{{3}}` brochure/budget qualifier |

**Code:** `patch_intro_video_interakt.py` (intro template) + `patch_whatsapp_templates.py` (welcome template).  
`{{2}}` / `{{3}}` are filled from Supabase project + brochure URL (Budget Matcher).

**CTWA / inbound WhatsApp:** same copy as above but sent as **session text** (no template API) — templates optional while 24h window is open.

---

## 1. `ssp_lead_intro_1`

| Field | Value |
|-------|-------|
| **Category** | Marketing |
| **Variables** | `{{1}}` = per-project YouTube video URL |
| **Source in code** | `scripts/patch_intro_video_interakt.py` |
| **Required for** | **Meta lead form** (1st WhatsApp bubble). CTWA uses session text with same copy. |

Vaani fills `{{1}}` from Supabase `projects.video_url` for the matched project.

### Per-project video URLs (for Meta sample + live runtime)

| Project | YouTube URL |
|---------|-------------|
| Singapore Miracle | https://youtu.be/-6t81PuwAYw |
| Singapore Marina | https://youtu.be/vuPRnuMkPfw |
| Singapore One Street | https://youtu.be/NKRHTXwnvC0 |
| The Grand Virasat | https://youtu.be/SlyFH5_Ywa8 |
| Singapore Oracle City | https://youtu.be/HVzU7ZxuI4M |
| Luxuria | *(add `video_url` in Supabase when available)* |

### COPY → Meta template body

```
Namaste! 🙏

Welcome to Sarthak Singapore Group — where trust meets excellence.

{{1}}

🎥
```

### COPY → Meta sample values

**{{1}}**
```
https://youtu.be/NKRHTXwnvC0
```

Use the URL for the project you are advertising. Vaani substitutes the correct link per lead at runtime.

### Filled example — Singapore Miracle (lead form)

```
Namaste! 🙏

Welcome to Sarthak Singapore Group — where trust meets excellence.

https://youtu.be/-6t81PuwAYw

🎥
```

---

## 2. `ssp_lead_intro_2`

| Field | Value |
|-------|-------|
| **Category** | Marketing |
| **Variables** | `{{1}}` = first name · `{{2}}` = project pitch · `{{3}}` = brochure link |
| **Source in code** | `scripts/patch_welcome_first_touch.py`, `scripts/patch_whatsapp_templates.py` |
| **Required for** | **Meta lead form** (2nd WhatsApp bubble). CTWA uses session text with same copy. |

Vaani opens every property message with: **Hi {name}! Main Vaani hoon, Sarthak Singapore Group se.**

**Meta lead form:** Vaani builds `{{2}}` and `{{3}}` from Supabase (project description + brochure URL). No free-form Claude text is sent.

### COPY THIS EXACTLY → Interakt template body

```
Hi {{1}}! Main Vaani hoon, Sarthak Singapore Group se.

{{2}}

Yeh lo project brochure — saari details isme hain:
{{3}}

Aapka approximate budget range kya hai? Aur aap 3 BHK ya 4 BHK prefer karenge? Uske hisaab se main suitable options shortlist kar dungi.

— Vaani, Sarthak Singapore Group
```

### COPY THESE SAMPLE VALUES → Interakt sample values

```text
{{1}}: Harshit
{{2}}: Singapore Marina premium project hai Sarthak Singapore Group ka.
{{3}}: https://your-project-brochure-link
```

`{{3}}` is only the brochure URL. The budget and 3 BHK / 4 BHK preference question is fixed in the template body.

Pick **{{2}}** and **{{3}}** from the project you are running ads for below.  
Vaani fills these automatically from the lead's project + Supabase brochure URL. You only paste them into Meta once for template approval.

---

### All SSP projects — {{2}} and {{3}} to copy

| Ad / form project name | Brochure URL (Supabase) |
|------------------------|-------------------------|
| Singapore Marina | https://drive.google.com/file/d/1ktab6kgQSJqD2nFhlKThlQB6p-j7m5YN/view?usp=sharing |
| Singapore One Street | https://drive.google.com/file/d/1Gz88lHK_hxLT-Jpguix61-j1F-0W5DYW/view?usp=sharing |
| Singapore Miracle | https://drive.google.com/file/d/194EzG_JfnEuXIE_kvYiuv3ZIwR5nc1Bh/view?usp=sharing |
| The Grand Virasat | https://drive.google.com/file/d/121pY5WL62w4yphKQXbSDdYYi6Aib1m-U/view?usp=sharing |
| Singapore Oracle City | https://drive.google.com/file/d/1BqGMkhemKuu92WTGIUao4Fbl4mOhjNvM/view?usp=sharing |
| Luxuria | *(no brochure in DB yet — add `brochure_url` in Supabase, then use block below)* |

---

#### Singapore Marina

**COPY → {{2}}**
```
Singapore Marina ke baare mein details share karti hoon — yeh premium 3 & 4 BHK project Vijay Nagar ke paas, Bombay Hospital ke nazdeek hai. Rooftop amenities aur spacious layouts ke saath complete lifestyle project hai.
```

**COPY → {{3}}**
```
Yeh lo brochure — saari details isme hain:
https://drive.google.com/file/d/1ktab6kgQSJqD2nFhlKThlQB6p-j7m5YN/view?usp=sharing
```

---

#### Singapore One Street

**COPY → {{2}}**
```
Singapore One Street ke baare mein details share karti hoon — yeh prime commercial & retail project hai, high footfall location par. Shops, showrooms aur offices ke liye strong investment opportunity hai.
```

**COPY → {{3}}**
```
Yeh lo brochure — saari details isme hain:
https://drive.google.com/file/d/1Gz88lHK_hxLT-Jpguix61-j1F-0W5DYW/view?usp=sharing
```

---

#### Singapore Miracle

**COPY → {{2}}**
```
Singapore Miracle ke baare mein details share karti hoon — thoughtfully planned residential project hai Indore mein, premium finishes aur smart layouts ke saath everyday convenience ke liye.
```

**COPY → {{3}}**
```
Yeh lo brochure — saari details isme hain:
https://drive.google.com/file/d/194EzG_JfnEuXIE_kvYiuv3ZIwR5nc1Bh/view?usp=sharing
```

---

#### The Grand Virasat

**COPY → {{2}}**
```
The Grand Virasat ke baare mein details share karti hoon — premium residential project hai, modern design aur quality construction ke saath. Family-friendly layout aur amenities ke liye excellent choice hai.
```

**COPY → {{3}}**
```
Yeh lo brochure — saari details isme hain:
https://drive.google.com/file/d/121pY5WL62w4yphKQXbSDdYYi6Aib1m-U/view?usp=sharing
```

---

#### Singapore Oracle City

**COPY → {{2}}**
```
Singapore Oracle City ke baare mein details share karti hoon — thoughtfully planned residential project with premium positioning and modern amenities in Indore.
```

**COPY → {{3}}**
```
Yeh lo brochure — saari details isme hain:
https://drive.google.com/file/d/1BqGMkhemKuu92WTGIUao4Fbl4mOhjNvM/view?usp=sharing
```

---

#### Luxuria

**COPY → {{2}}**
```
Luxuria ke baare mein details share karti hoon — upscale amenities, elegant design aur Sarthak Singapore Group ki trusted quality ke saath premium living ka experience deta hai.
```

**COPY → {{3}}** *(until brochure is uploaded to Supabase)*
```
Main aapko brochure aur project details jaldi share karti hoon.

Aapka approximate budget range kya hai? Uske hisaab se main 3 BHK / 4 BHK ya suitable size options shortlist kar dungi.
```

**COPY → {{3}}** *(after you add brochure URL in Supabase `projects` table)*
```
Yeh lo brochure — saari details isme hain:
PASTE_LUXURIA_BROCHURE_URL_HERE

Aapka approximate budget range kya hai? Uske hisaab se main 3 BHK / 4 BHK ya suitable size options shortlist kar dungi.
```

---

### Filled example — Singapore Marina

```
Hi Harshit! Main Vaani hoon, Sarthak Singapore Group se.

Singapore Marina ke baare mein details share karti hoon — yeh premium 3 & 4 BHK project Vijay Nagar ke paas, Bombay Hospital ke nazdeek hai. Rooftop amenities aur spacious layouts ke saath complete lifestyle project hai.

Yeh lo brochure — saari details isme hain:
https://drive.google.com/file/d/1ktab6kgQSJqD2nFhlKThlQB6p-j7m5YN/view?usp=sharing

Aapka approximate budget range kya hai? Uske hisaab se main 3 BHK / 4 BHK ya suitable size options shortlist kar dungi.
```

---

# PART B — FOLLOW-UPS

The five legacy follow-up templates have been removed. Do not create or use them.

---

# PART B1 — VISUAL PROJECT RE-ENGAGEMENT (not welcome / not first touch)

This is a **separate campaign template** for leads who have already received the normal welcome and then went quiet. It must **not** replace, alter, or be sent with `ssp_lead_intro_1` / `ssp_lead_intro_2`.

Use it only when the lead is eligible for marketing outreach, has not opted out/DND, and matches one of these segments:

- brochure received but no meaningful reply after 24–72 hours;
- asked for location, price, or availability but did not book a visit;
- warm/hot lead with no recent activity.

Do not send it to a lead with an active confirmed visit, a no-show being handled, or a lead already in a human-sales conversation.

## 8. `ssp_campaign_project_visit_image` *(NEW — image header + Book Visit button)*

| Field | Value |
|-------|-------|
| **Category** | Marketing |
| **Recipient** | Existing lead; re-engagement only |
| **Header** | **Image** — project-specific campaign image |
| **Variables** | `{{1}}` = first name · `{{2}}` = project name · `{{3}}` = short verified location/USP line · `{{4}}` = one verified project feature/proof line |
| **Button** | Quick Reply: `Book Visit Now` |
| **Optional button** | Quick Reply: `Send Details` |
| **Do not use for** | Welcome, Meta lead-form first touch, CTWA first touch, or active human takeover |

### Header image setup — required

1. In Meta/Interakt, choose **Header → Image** and upload a representative project image as the approval sample.
2. Store the final image in **Supabase Storage** and save its stable, public HTTPS URL against that project (recommended field: `projects.campaign_image_url`).
3. At runtime, n8n must pass that public URL as Interakt `template.headerValues[0]`.
4. A Supabase Storage URL alone does **not** create or approve a WhatsApp template; the template must still be created in Meta and synced to Interakt.
5. Do not use an expiring Supabase signed URL for this header. Interakt/Meta must be able to retrieve the image when the template is sent.

### COPY → Meta template body

```text
Hi {{1}},

{{2}} mein aapki interest ke liye ek quick update hai.

📍 {{3}}
✨ {{4}}

Project ko site par dekhna details samajhne ka best way hai. Neeche *Book Visit Now* tap karke convenient visit slot choose karein.

— Vaani, Sarthak Singapore Group
```

### COPY → Meta sample values

**{{1}}**
```text
Raj
```

**{{2}}**
```text
ALIENS HUB
```

**{{3}}**
```text
Near Bharat Future City, Hyderabad
```

**{{4}}**
```text
Hilltop villa plots with reserve-forest surroundings and open hill views.
```

### Button configuration in Meta / Interakt

Use a **Quick Reply**, not a static website CTA, for the initial rollout:

| Order | Button type | Visible label | Expected inbound text / payload |
|-------|-------------|---------------|---------------------------------|
| 1 | Quick Reply | `Book Visit Now` | `Book Visit Now` |
| 2 *(optional)* | Quick Reply | `Send Details` | `Send Details` |

Quick Reply keeps the buyer inside WhatsApp and gives Vaani an identifiable inbound event to begin the day/time booking flow. A URL/WhatsApp Flow booking button can replace it later once the booking endpoint and slot availability are implemented.

### Required future n8n send contract — do not deploy until wired

The current workflow does **not** send this new campaign template yet. When wired, the Interakt request must include this shape:

```json
{
  "countryCode": "+91",
  "phoneNumber": "9876543210",
  "type": "Template",
  "template": {
    "name": "ssp_campaign_project_visit_image",
    "languageCode": "en",
    "headerValues": ["https://<public-supabase-storage-url>/campaign-image.jpg"],
    "bodyValues": ["Raj", "ALIENS HUB", "Near Bharat Future City, Hyderabad", "Hilltop villa plots with reserve-forest surroundings and open hill views."]
  }
}
```

Record the Interakt message id, campaign/template name, image URL, button click/reply, and resulting visit outcome. That gives us a clean measurement of whether this visual campaign actually improves conversion.

---

# PART C — SITE VISITS (lead + salesperson)

**Lead templates** — sent to customer WhatsApp.  
**Salesperson templates** (`ssp_sales_*`) — sent to project specialist WhatsApp (template required — no 24h session window).

---

## 6. `ssp_site_visit_booked` *(NEW — lead)*

| Field | Value |
|-------|-------|
| **Category** | Utility |
| **When** | Immediately after Vaani confirms site visit date/time |
| **Recipient** | Lead |
| **Variables** | `{{1}}` = first name · `{{2}}` = project · `{{3}}` = date & time · `{{4}}` = map link · `{{5}}` = salesperson name · `{{6}}` = salesperson phone |

### COPY → Meta template body

```
Hi {{1}},

Your site visit for {{2}} is confirmed for {{3}}.

📍 Location: {{4}}

Our team member {{5}} will receive you. Contact: {{6}}

Reply RESCHEDULE if you need another time.

— Vaani, Sarthak Singapore Group
```

### COPY → Meta sample values

**{{1}}** `Harshit` · **{{2}}** `Riyasat Mahal` · **{{3}}** `Sun, 29 Jun, 4:00 PM IST`  
**{{4}}** `https://maps.google.com/?q=Riyasat+Mahal+Indore` · **{{5}}** `Anil Sindhiya` · **{{6}}** `+91 98934 12663`

---

## Universal project-aware visit reminders

Use these five templates after a visit is booked. They are **universal**: at send time, provide the booked project's approved image in the image header and fill the project, visit, map, and salesperson variables below. Send only while the visit remains scheduled and in the future; on reschedule, cancel the old schedule and create a new one. There is no no-show or post-visit template in this sequence.

**Meta sample values for all five:** `Harshit` · `Singapore Marina` · `28 August` · `Friday` · `5:30 PM` · `https://maps.app.goo.gl/example` · `Pooja Joshi` · `7471170193`.

---

## 7. `ssp_visit_confirmed_1`

| Field | Value |
|-------|-------|
| **Category** | Utility |
| **When** | Immediately after a site visit is successfully booked |
| **Recipient** | Lead |
| **Header** | Image — booked project's approved image |
| **Variables** | `{{1}}` first name · `{{2}}` project · `{{3}}` visit date · `{{4}}` day · `{{5}}` visit time · `{{6}}` location / Maps link · `{{7}}` salesperson · `{{8}}` salesperson phone |

### COPY → Meta template body

```text
Hi {{1}}! 🎉

Your site visit is officially booked. ✅

📍 {{2}}
📅 {{3}} ({{4}})
🕒 {{5}}

📌 Location: {{6}}

Aapko site par {{7}} personally assist karenge.
📞 Contact: {{8}}

Ab bas ek kaam baaki hai...

Aap aa jaiye. 😊

✨ Aapka intezaar rahega!
```

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `Need Directions` |
| Quick Reply | `Reschedule Visit` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Marina`

**{{3}}** `28 August`

**{{4}}** `Friday`

**{{5}}** `5:30 PM`

**{{6}}** `https://maps.app.goo.gl/example`

**{{7}}** `Pooja Joshi`

**{{8}}** `7471170193`

---

## 8. `ssp_visit_confirmed_2`

| Field | Value |
|-------|-------|
| **Category** | Utility |
| **When** | 24 hours before the scheduled site visit |
| **Recipient** | Lead |
| **Header** | Image — booked project's approved image |
| **Variables** | `{{1}}` first name · `{{2}}` project · `{{3}}` visit date · `{{4}}` day · `{{5}}` visit time · `{{6}}` location / Maps link · `{{7}}` salesperson · `{{8}}` salesperson phone |

### COPY → Meta template body

```text
Hi {{1}}! 😊

Kal mil rahe hain! 🎉

📍 {{2}}
📅 {{3}} ({{4}})
🕒 {{5}}

📌 Location: {{6}}

Aapke visit ke liye {{7}} ready rahenge.
📞 Contact: {{8}}

Ab bas ek cheez baaki hai...

Aapka aana. ❤️

✨ Kal aapka intezaar rahega!
```

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `Need Directions` |
| Quick Reply | `Reschedule Visit` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Marina`

**{{3}}** `28 August`

**{{4}}** `Friday`

**{{5}}** `5:30 PM`

**{{6}}** `https://maps.app.goo.gl/example`

**{{7}}** `Pooja Joshi`

**{{8}}** `7471170193`

---

## 9. `ssp_visit_confirmed_3`

| Field | Value |
|-------|-------|
| **Category** | Utility |
| **When** | 2–3 hours before the scheduled site visit |
| **Recipient** | Lead |
| **Header** | Image — booked project's approved image |
| **Variables** | `{{1}}` first name · `{{2}}` project · `{{3}}` visit date · `{{4}}` day · `{{5}}` visit time · `{{6}}` location / Maps link · `{{7}}` salesperson · `{{8}}` salesperson phone |

### COPY → Meta template body

```text
Hi {{1}}! ☕

Coffee ready hai...

Aur hum bhi. 😊

Aaj milte hain at {{2}}!

📅 {{3}} ({{4}})
🕒 {{5}}

📌 Location: {{6}}

Aapko {{7}} personally assist karenge.
📞 Contact: {{8}}

Bas safe drive karke aa jaiye...

✨ Aapka intezaar rahega!
```

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `I'm On My Way` |
| Quick Reply | `Need Directions` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Marina`

**{{3}}** `28 August`

**{{4}}** `Friday`

**{{5}}** `5:30 PM`

**{{6}}** `https://maps.app.goo.gl/example`

**{{7}}** `Pooja Joshi`

**{{8}}** `7471170193`

---

## 10. `ssp_visit_confirmed_4`

| Field | Value |
|-------|-------|
| **Category** | Utility |
| **When** | 30–45 minutes before the scheduled site visit |
| **Recipient** | Lead |
| **Header** | Image — booked project's approved image |
| **Variables** | `{{1}}` first name · `{{2}}` project · `{{3}}` visit date · `{{4}}` day · `{{5}}` visit time · `{{6}}` location / Maps link · `{{7}}` salesperson · `{{8}}` salesperson phone |

### COPY → Meta template body

```text
Hi {{1}}! 🚗

Bas thodi der aur...

Hum {{2}} par ready hain. 😊

📅 {{3}} ({{4}})
🕒 {{5}}

📌 Location: {{6}}

{{7}} site par aapka intezaar kar rahe hain.
📞 Contact: {{8}}

Safe drive karke aaiye...

✨ Gate par aapka intezaar rahega!
```

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `I'm Reaching` |
| Quick Reply | `Need Directions` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Marina`

**{{3}}** `28 August`

**{{4}}** `Friday`

**{{5}}** `5:30 PM`

**{{6}}** `https://maps.app.goo.gl/example`

**{{7}}** `Pooja Joshi`

**{{8}}** `7471170193`

---

## 11. `ssp_visit_confirmed_5`

| Field | Value |
|-------|-------|
| **Category** | Utility |
| **When** | At the scheduled visit time, as the final welcome message |
| **Recipient** | Lead |
| **Header** | Image — booked project's approved image |
| **Variables** | `{{1}}` first name · `{{2}}` project · `{{3}}` visit date · `{{4}}` day · `{{5}}` visit time · `{{6}}` location / Maps link · `{{7}}` salesperson · `{{8}}` salesperson phone |

### COPY → Meta template body

```text
Hi {{1}}! ❤️

Aapka visit time ho gaya hai — hum ready hain. 😊

📍 {{2}}
📅 {{3}} ({{4}})
🕒 {{5}}

📌 Location: {{6}}

Aapke host today: {{7}}
📞 Contact: {{8}}

Safe journey. 😊

✨ Welcome to {{2}} — hum aapka dil se intezaar kar rahe hain!
```

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `I'm Here` |
| Quick Reply | `Call Executive` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Marina`

**{{3}}** `28 August`

**{{4}}** `Friday`

**{{5}}** `5:30 PM`

**{{6}}** `https://maps.app.goo.gl/example`

**{{7}}** `Pooja Joshi`

**{{8}}** `7471170193`

---

# PART D — SALESPERSON ALERTS (internal)

These go to the **project salesperson's personal WhatsApp** (not the lead). Interakt **requires an approved template** — session text will fail with *"Customer has not messaged within last 24 hours"*.

**Source in code:** `scripts/patch_new_lead_salesperson_notify.py`, `scripts/patch_location_request.py`, `scripts/patch_visit_manager.py` *(visit reminders — sales variants pending wire-up)*

---

## 11. `ssp_sales_new_lead_9a`

| Field | Value |
|-------|-------|
| **Category** | Utility |
| **When** | Immediately when a **new** (non-duplicate) lead is captured |
| **Recipient** | `projects.salesperson_phone` for matched project |
| **Variables** | See mapping below — **order must match code** |

### Variable mapping (code → template)

| Var | Vaani fills with |
|-----|------------------|
| `{{1}}` | Project display name (e.g. `Singapore Miracle`) |
| `{{2}}` | Lead name |
| `{{3}}` | Lead phone |
| `{{4}}` | Lead ID |
| `{{5}}` | Source (e.g. `ctwa_whatsapp`, `meta_lead_form`) |
| `{{6}}` | Lead's first message (max 220 chars) — CTWA prefill or form text |

### COPY → Meta template body

```
🆕 NEW LEAD — {{1}}

Name: {{2}}
Phone: {{3}}
Lead ID: {{4}}
Source: {{5}}
Message: {{6}}

Vaani is sending welcome + brochure now. Please call within 15 minutes!
```

### COPY → Meta sample values

**{{1}}**
```
Singapore Miracle
```

**{{2}}**
```
Rahul Sharma
```

**{{3}}**
```
+919876543210
```

**{{4}}**
```
L-403917
```

**{{5}}**
```
ctwa_whatsapp
```

**{{6}}**
```
Interested in Miracle, send me details #miracle
```

### Filled example (exactly what Vaani sends — CTWA)

```
🆕 NEW LEAD — Singapore Miracle

Name: Rahul Sharma
Phone: +919876543210
Lead ID: L-403917
Source: ctwa_whatsapp
Message: Interested in Miracle, send me details #miracle

Vaani is sending welcome + brochure now. Please call within 15 minutes!
```

---

## 12. `ssp_sales_lead_hot` *(NEW)*

| Field | Value |
|-------|-------|
| **Category** | Utility |
| **When** | Lead score crosses **hot** threshold (≥ 70) or status becomes `hot` |
| **Recipient** | Project salesperson |
| **Variables** | `{{1}}` = project · `{{2}}` = lead name · `{{3}}` = phone · `{{4}}` = score · `{{5}}` = lead ID · `{{6}}` = last message (max 200 chars) |

### COPY → Meta template body

```
🔥 HOT LEAD — {{1}}

Name: {{2}}
Phone: {{3}}
Score: {{4}}
Lead ID: {{5}}

Last message: {{6}}

Please call today — high buying intent.
```

### COPY → Meta sample values

**{{1}}** `Riyasat Mahal` · **{{2}}** `Rahul Sharma` · **{{3}}** `+919876543210` · **{{4}}** `75` · **{{5}}** `L-403917` · **{{6}}** `Sunday 4pm site visit confirm karna hai`

---

## 13. `_ssp_sales_site_visit_booked` *(NEW)*

| Field | Value |
|-------|-------|
| **Category** | Utility |
| **When** | Lead books / confirms a site visit |
| **Recipient** | Project salesperson |
| **Variables** | `{{1}}` = lead name · `{{2}}` = phone · `{{3}}` = project · `{{4}}` = visit date & time · `{{5}}` = score · `{{6}}` = lead ID |

### COPY → Meta template body

```
🏠 SITE VISIT BOOKED

Lead: {{1}}
Phone: {{2}}
Project: {{3}}
When: {{4}}
Score: {{5}} ({{6}})

Please be ready at the site. Reply in Interakt if you need to reassign.
```

### COPY → Meta sample values

**{{1}}** `Rahul Sharma` · **{{2}}** `+919876543210` · **{{3}}** `Singapore Marina` · **{{4}}** `Sun, 29 Jun, 4:00 PM IST` · **{{5}}** `72` · **{{6}}** `L-403917`

---

## 13A. `ssp_sales_lead_handoff` *(NEW universal handoff)*

| Field | Value |
|-------|-------|
| **Category** | Utility |
| **When** | Vaani tells a lead: "main team ko inform kar deti hoon", "Priyanka ko forward kar dungi", callback requested, complaint/escalation, or connect-to-owner intent |
| **Recipient** | Project salesperson or configured fallback salesperson |
| **Variables** | `{{1}}` = project · `{{2}}` = lead name · `{{3}}` = phone · `{{4}}` = lead ID · `{{5}}` = reason · `{{6}}` = latest lead message |

### COPY → Meta template body

```
🔔 LEAD HANDOFF — {{1}}

Lead: {{2}}
Phone: {{3}}
Lead ID: {{4}}
Reason: {{5}}

Latest message: {{6}}

Vaani has told the lead that the team will be informed. Please call or reply as soon as possible.
```

### COPY → Meta sample values

**{{1}}** `Singapore One Street` · **{{2}}** `Yadav ji` · **{{3}}** `+916268389911` · **{{4}}** `L-606102` · **{{5}}** `Complaint / handoff requested` · **{{6}}** `Project mein boundary wall aur maintenance ka issue hai`

---

## 14. `ssp_sales_visit_reminder_24h` *(NEW)*

| Field | Value |
|-------|-------|
| **Category** | Utility |
| **When** | 24 hours before scheduled site visit |
| **Recipient** | Project salesperson |
| **Variables** | `{{1}}` = lead name · `{{2}}` = phone · `{{3}}` = project · `{{4}}` = date & time |

### COPY → Meta template body

```
⏰ VISIT TOMORROW

Lead: {{1}}
Phone: {{2}}
Project: {{3}}
Scheduled: {{4}}

Please confirm you will receive the client at the site.
```

### COPY → Meta sample values

**{{1}}** `Rahul Sharma` · **{{2}}** `919876543210` · **{{3}}** `Riyasat Mahal` · **{{4}}** `Sun, 29 Jun, 4:00 PM IST`

---

## 15. `ssp_sales_visit_reminder_2h` *(NEW)*

| Field | Value |
|-------|-------|
| **Category** | Utility |
| **When** | ~2 hours before scheduled site visit |
| **Recipient** | Project salesperson |
| **Variables** | `{{1}}` = lead name · `{{2}}` = phone · `{{3}}` = project · `{{4}}` = time · `{{5}}` = map link |

### COPY → Meta template body

```
⏰ VISIT IN 2 HOURS

Lead: {{1}}
Phone: {{2}}
Project: {{3}}
Time: {{4}}
Map: {{5}}

Client is on the way — please be at the site.
```

### COPY → Meta sample values

**{{1}}** `Rahul Sharma` · **{{2}}** `919876543210` · **{{3}}** `Singapore Marina` · **{{4}}** `4:00 PM today` · **{{5}}** `https://maps.google.com/?q=Singapore+Marina+Indore`

---

## 16. `ssp_sales_location_request`

| Field | Value |
|-------|-------|
| **Category** | Utility |
| **When** | Lead asks for location / map / address |
| **Recipient** | Project salesperson WhatsApp |
| **Variables** | See mapping below |

### Variable mapping (code → template)

| Var | Vaani fills with |
|-----|------------------|
| `{{1}}` | Lead name |
| `{{2}}` | Lead phone |
| `{{3}}` | Project name |
| `{{4}}` | Lead's location-request message (max 200 chars) |
| `{{5}}` | Address text from Supabase (`location_text`) or `—` |
| `{{6}}` | Google Maps link (`map_link`) or `—` |
| `{{7}}` | `Your contact shown to lead: {SP name} — {SP phone}` or `—` if no SP name |

> **Meta rule:** `{{7}}` must appear **before** the closing static line — variables cannot be the last line of the template body.

### COPY → Meta template body

```
📍 LOCATION REQUEST

Lead: {{1}}
Phone: {{2}}
Project: {{3}}

Message: {{4}}

Address: {{5}}
Map: {{6}}

{{7}}
Vaani shared map + address with the lead.
```

### COPY → Meta sample values

**{{1}}**
```
Rahul Sharma
```

**{{2}}**
```
919876543210
```

**{{3}}**
```
Singapore Marina
```

**{{4}}**
```
Please share location and google maps link
```

**{{5}}**
```
Vijay Nagar, Near Bombay Hospital, Indore
```

**{{6}}**
```
https://maps.google.com/?q=Singapore+Marina+Indore
```

**{{7}}**
```
Your contact shown to lead: Pooja Joshi — +91 98765 43210
```

### Filled example (exactly what Vaani sends)

```
📍 LOCATION REQUEST

Lead: Rahul Sharma
Phone: 919876543210
Project: Singapore Marina

Message: Please share location and google maps link

Address: Vijay Nagar, Near Bombay Hospital, Indore
Map: https://maps.google.com/?q=Singapore+Marina+Indore

Your contact shown to lead: Pooja Joshi — +91 98765 43210
Vaani shared map + address with the lead.
```

---

# PART E — SITE VISITS (lead + salesperson)

No show :## 1. `ssp_no_show_1`

| Field | Value |
|-------|-------|
| **Category** | Utility + Re-engagement |
| **When** | Sent after the lead misses their scheduled site visit |
| **Recipient** | Lead |
| **Variables** | `{{1}}` = First Name · `{{2}}` = Project Name |

### COPY → Meta template body

Hi {{1}}! 😊

**Lagta hai is baar hum mil nahi paaye.**

Koi baat nahi...

Kabhi kabhi plans change ho jaate hain.

Hum bas itna chahenge ki aap **{{2}}** ko ek mauka zaroor dein.

Baaki decision site dekhne ke baad lijiye.

✨ **Naya time choose karte hain? Hum phir se aapka intezaar karenge.**

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `Rebook Visit` |
| Quick Reply | `Call Me` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Marina`

## 2. `ssp_no_show_2`

| Field | Value |
|-------|-------|
| **Category** | Utility + Re-engagement |
| **When** | Sent 1 day after the lead missed their scheduled site visit |
| **Recipient** | Lead |
| **Variables** | `{{1}}` = First Name · `{{2}}` = Project Name |

### COPY → Meta template body

Hi {{1}}! 👋

**Good news... 😊**

**Aapke liye opportunity abhi bhi wahi hai.**

Hum samajhte hain ki kabhi kabhi schedule busy ho jaata hai.

Isliye socha ek baar phir yaad dila dein...

**{{2}}** aapka wait kar raha hai.

Sirf ek site visit...

Aur ho sakta hai aapko wahi mil jaaye jise aap itne dinon se dhoond rahe the.

✨ **Iss baar milte hain?**

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `Rebook Visit` |
| Quick Reply | `This Weekend` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Marina`

## 3. `ssp_no_show_3`

| Field | Value |
|-------|-------|
| **Category** | Utility + Re-engagement |
| **When** | Sent 2–3 days after the lead missed the scheduled site visit |
| **Recipient** | Lead |
| **Variables** | `{{1}}` = First Name · `{{2}}` = Project Name |

### COPY → Meta template body

Hi {{1}}! 😊

**Kabhi kabhi best plans postpone ho jaate hain...**

**Cancel nahi. ❤️**

Last time hum mil nahi paaye...

Lekin hum abhi bhi chahenge ki aap **{{2}}** ko ek baar khud experience karein.

Photos aur videos sirf project dikhate hain...

**Feeling sirf site visit par aati hai.**

✨ **Ek naya time choose karte hain? Is baar hum phir se aapka intezaar karenge.**

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `Rebook Visit` |
| Quick Reply | `Need Help` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Marina`

## 4. `ssp_no_show_4`

| Field | Value |
|-------|-------|
| **Category** | Utility + Re-engagement |
| **When** | Sent 4–5 days after a missed site visit to reconnect with the lead's original interest |
| **Recipient** | Lead |
| **Variables** | `{{1}}` = First Name · `{{2}}` = Project Name |

### COPY → Meta template body

Hi {{1}}! 👋

**Ek sawaal poochun? 🤔**

Agar **{{2}}** ne pehli baar aapka attention grab na kiya hota...

Toh shayad aap enquiry bhi na karte.

Aur agar enquiry na ki hoti...

Toh site visit bhi book na hoti.

Ho sakta hai bas timing saath nahi de paayi.

😊 **Iss baar timing hum par chhod dijiye.**

Aap sirf apna convenient time batayiye...

**Baaki sab hum manage kar lenge.**

✨ **Chaliye, iss baar mulaqat pakki karte hain.**

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `Rebook Visit` |
| Quick Reply | `Call Me` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Marina`

## 5. `ssp_no_show_5`

| Field | Value |
|-------|-------|
| **Category** | Utility + Warm Re-engagement |
| **When** | Final follow-up after the lead missed their scheduled site visit |
| **Recipient** | Lead |
| **Variables** | `{{1}}` = First Name · `{{2}}` = Project Name |

### COPY → Meta template body

Hi {{1}}! 😊

**Darwaza abhi bhi khula hai...**

Aur hum bhi. ❤️

Kabhi kabhi busy schedule ki wajah se plans miss ho jaate hain.

Bilkul theek hai.

Lekin hum nahi chahenge ki aap bina dekhe hi **{{2}}** ke baare mein decision lein.

Sirf ek baar aa jaiye...

Project dekhiye...

Questions poochiye...

Decision poori tarah aapka rahega.

✨ **Jab bhi aap ready hon... hum wahi milenge, muskurate hue.**

**Aapka intezaar rahega. ❤️**

### COPY → Meta buttons

| Type | Button text |
|------|-------------|
| Quick Reply | `Rebook Visit` |
| Quick Reply | `Talk to Advisor` |

### COPY → Meta sample values

**{{1}}** `Harshit`

**{{2}}** `Singapore Marina`

# PART F — Set up templates + webhook in Interakt

SSP uses **Interakt** as the messaging provider (`MESSAGING_PROVIDER=interakt`). Templates must exist in **Meta** first, then sync to Interakt.

### Step 0 — Paste n8n webhook URL (do this first)

1. Log in to [Interakt](https://app.interakt.ai).
2. Go to **Settings** → **Developer Settings** (or **Integrations** → **Webhooks**).
3. **Webhook URL** — paste exactly:

```
https://n8n.ivvlin.com/webhook/interakt-inbound
```

4. Enable event: **`message_received`** (minimum).
5. Save.

> Vaani receives all inbound WhatsApp here → Supabase + Zoho + AI reply. No separate Zoho/bothooks URL in Interakt.

### Step 1 — Create in Meta Business Manager (priority order)

**New Vaani number — create these first:**

1. `ssp_sales_new_lead_9a` + `ssp_sales_lead_handoff` + `ssp_sales_lead_hot` — salesperson alerts
2. `_ssp_sales_site_visit_booked` + `ssp_site_visit_booked` — visit booking
3. `ssp_visit_reminder_24h` + `ssp_sales_visit_reminder_24h` — 24h reminders (lead + salesperson)
4. `ssp_visit_reminder_2h` + `ssp_sales_visit_reminder_2h` — 2h reminders (lead + salesperson)
5. `ssp_sales_location_request`
6. Follow-up templates (`ssp_followup_*`)
7. Meta lead form only: `ssp_lead_intro_1` + `ssp_lead_intro_2`

1. Open [Meta Business Suite](https://business.facebook.com) → **WhatsApp Manager** → **Message templates**.
2. Click **Create template**.
3. For each template:
   - **Name:** exact lowercase name (e.g. `ssp_lead_intro_1`)
   - **Category:** Marketing or Utility (as listed per template above)
   - **Language:** English
   - **Body:** copy from the **COPY → Meta template body** block in this doc — variable count and order must match
   - **Samples:** paste sample values for every `{{n}}` variable
4. Submit and wait for **Approved** status (usually minutes to 24h).

### Step 2 — Sync Meta templates into Interakt

1. Log in to [Interakt](https://app.interakt.ai).
2. Go to **Settings** → **WhatsApp** → **Templates** (or **Campaigns → Templates** depending on UI version).
3. Click **Sync templates from Meta** / **Refresh** — approved Meta templates should appear with the same name.
4. Confirm each of the **20 template names** shows status **Approved** in Interakt.
5. If a template is missing: re-check the name spelling in Meta (must be identical) and sync again.

### Step 3 — Configure n8n environment variables

On the n8n workflow (`KJ7xHvkYnMtJ9EKe`), set:

```
MESSAGING_PROVIDER=interakt
INTERAKT_API_KEY=<your Interakt API key>
INTERAKT_COUNTRY_CODE=+91
INTERAKT_TEMPLATE_LANG=en
SSP_WA_TEMPLATE_LANG=en
SSP_WA_TPL_SALES_NEW_LEAD=ssp_sales_new_lead_9a
SSP_WA_TPL_SALES_LEAD_HOT=ssp_sales_lead_hot
SSP_WA_TPL_SALES_HANDOFF=ssp_sales_lead_handoff
SSP_WA_TPL_SALES_SITE_VISIT_BOOKED=_ssp_sales_site_visit_booked
SSP_WA_TPL_SITE_VISIT_BOOKED=ssp_site_visit_booked
SSP_WA_TPL_SALES_VISIT_24H=ssp_sales_visit_reminder_24h
SSP_WA_TPL_SALES_VISIT_2H=ssp_sales_visit_reminder_2h
SSP_WA_TPL_SALES_LOCATION=ssp_sales_location_request
```

Set all other `SSP_WA_TPL_*` vars from the checklist if you rename any template.

**Critical:** `INTERAKT_TEMPLATE_LANG` must match the language code Interakt shows for the template (usually `en`). A mismatch causes *template not found* errors.

### Step 4 — Register salesperson numbers in Interakt (recommended)

For internal alerts to deliver reliably:

1. In Interakt → **Contacts** → add each salesperson phone (`91XXXXXXXXXX` format).
2. Optionally tag them as `salesperson` for your own tracking.
3. Salespeople do **not** need to message first if you use approved templates — that is the whole point of `ssp_sales_new_lead_9a` and `ssp_sales_location_request`.

### Step 5 — Smoke test

1. Send a test CTWA lead on a test number.
2. In n8n execution log, open **Notify Salesperson via WhatsApp** — payload should show:
   ```json
   { "type": "Template", "template": { "name": "ssp_sales_new_lead_9a", "languageCode": "en", "bodyValues": [...] } }
   ```
3. Salesperson should receive the exact filled example from Part D within seconds.
4. If error *template not found*: sync Interakt again or check name/lang.
5. If error *customer not available*: add phone to Interakt contacts or verify `INTERAKT_COUNTRY_CODE`.

### Step 6 — Redeploy workflow (after doc/code updates)

From `ivvlyn-dashboard/`:

```bash
python3 scripts/deploy-natural-vaani-reply.py
```

This applies template-based salesperson notify patches to the live workflow.

---

# PART F — Verification table (doc ↔ code)

| Template | Vars | Code file | Matches doc? |
|----------|------|-----------|--------------|
| `ssp_lead_intro_1` | 1 (video URL) | `patch_intro_video_interakt.py` | ✅ lead form = template; CTWA = session text |
| `ssp_lead_intro_2` | 3 | `patch_whatsapp_templates.py` | ✅ lead form = template; CTWA = session text |
| `ssp_site_visit_booked` | 6 | `patch_visit_map_send.py` | 🔜 wire after Meta approve |
| `ssp_visit_confirmed_1` | 8 | *(pending)* | 🔜 create and wire |
| `ssp_visit_confirmed_2` | 8 | *(pending)* | 🔜 create and wire |
| `ssp_visit_confirmed_3` | 8 | *(pending)* | 🔜 create and wire |
| `ssp_visit_confirmed_4` | 8 | *(pending)* | 🔜 create and wire |
| `ssp_visit_confirmed_5` | 8 | *(pending)* | 🔜 create and wire |
| `ssp_sales_new_lead_9a` | 6 | `patch_new_lead_salesperson_notify.py` | ✅ |
| `ssp_sales_lead_hot` | 6 | *(pending)* | 🔜 create template first |
| `ssp_sales_lead_handoff` | 6 | `patch_notify_graph_http.py` | ✅ connect-owner / handoff |
| `_ssp_sales_site_visit_booked` | 6 | `patch_visit_map_send.py` | ✅ |
| `ssp_sales_visit_reminder_24h` | 4 | `patch_visit_manager.py` | 🔜 parallel to lead 24h |
| `ssp_sales_visit_reminder_2h` | 5 | `patch_visit_manager.py` | 🔜 parallel to lead 2h |
| `ssp_sales_location_request` | 7 | `patch_location_request.py` | ✅ |
| ~~`ssp_followup_email_nudge`~~ | — | *(removed)* | ❌ do not create |

---

## Quick notes

- **Meta lead form:** requires `ssp_lead_intro_1` + `ssp_lead_intro_2` — create before launching lead ads.
- **CTWA / inbound WhatsApp:** welcome bubbles are session text; templates optional while 24h window is open.
- **Follow-up engine:** always sends approved templates; Claude fills variables only. Free-form starts when lead replies.
- **Salesperson alerts:** must use templates — prioritize `ssp_sales_new_lead_9a`, `ssp_sales_lead_handoff`, `ssp_sales_lead_hot`, `_ssp_sales_site_visit_booked`.
- **Visit reminders:** create **both** lead (`ssp_visit_reminder_*`) and salesperson (`ssp_sales_visit_reminder_*`) pairs.
- **Interakt webhook:** `https://n8n.ivvlin.com/webhook/interakt-inbound` in **Settings → Developer Settings**.
- **Emojis:** kept where Vaani uses them. Remove from template body if Meta rejects and resubmit.
