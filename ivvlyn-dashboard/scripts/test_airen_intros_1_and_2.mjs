import assert from "node:assert/strict";

const AIREN_PROJECTS = [
  {
    name: "akashneem-palms",
    display_name: "Akashneem Palms",
    description: "Akashneem Palms, Nawda Panth, plotted residential project, premium plots, landscaped gardens, kids play area, meditation garden, cricket pitch, multi-purpose turf, mini golf, party lawn, temple, airport connectivity, Super Corridor connectivity",
    configurations: "583 plots; sizes : 800-1200 sqft",
    brochure_url: "https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/brochures/Akashneem%20Palms%20Brochure-10mb.pdf",
    video_url: "https://youtu.be/k4lwciH0tUE?si=I-ziCgJZdkAybmv8",
    location_text: "Nawdapanth, Indore",
    map_link: "https://maps.app.goo.gl/W4ziuAqKdvZXGAzB9"
  },
  {
    name: "safal-repose",
    display_name: "Safal Repose",
    description: "Safal Repose, plotted residential community, peaceful second-home concept, gated layout, landscaped open spaces, clubhouse, cricket turf, gymnasium, pickleball court, skating ring, kids play area, indoor games, party lawn, yoga pavilion, meditation deck, lotus pond, near Phoenix Citadel Mall",
    configurations: "145 plots; sqft : 3600-5500 sqft",
    brochure_url: "https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/brochures/Safal%20Repose%20Brochure.pdf",
    video_url: "https://youtu.be/IU8mnUJlGwU?si=F11k9_OSORfWnkxZ",
    location_text: "Ankya, Indore",
    map_link: "https://maps.app.goo.gl/UpEJ98QWA8n9UCeZ6"
  },
  {
    name: "airen-woodlands",
    display_name: "Airen Woodlands",
    description: "Airen Woodlands, premium residential plots, Bicholi Hapsi, garden-facing plots, city forest surroundings, clubhouse, swimming pool, mini golf, kids play area, jogging track, party lawn, EV charging.",
    configurations: "155 plots; sizes : 5000+ sqft",
    brochure_url: "https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/brochures/Airen%20Woodlands%20Brochure.pdf",
    video_url: "https://youtu.be/Fs52udYGLH4?si=8Tk6kNBSAvetpgkm",
    location_text: "Bicholi Hapsi",
    map_link: "https://maps.app.goo.gl/w5xC7CgNaBqRgJdK6"
  },
  {
    name: "safal-garden-city",
    display_name: "Safal Garden City",
    description: "Safal Garden City, Hingoniya, Khatri Khedi, residential plots, landscaped gardens, clubhouse, temple, jogging track, open gym, kids play area, party lawns, tennis & pickleball courts, wide roads.",
    configurations: "1100 plots; sizes : 800-2000 sqft",
    brochure_url: "https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/brochures/Safal%20Garden%20City%20Brochure.pdf",
    video_url: "https://youtu.be/0FMlC60emPA?si=CQWh-C5fNX3ni2Ib",
    location_text: "Hingoniya, Kanadiya road",
    map_link: "https://maps.app.goo.gl/CpS9UCGFUUPGr9LT7"
  }
];

function buildIntro1Payload(phone, videoUrl) {
  return {
    countryCode: "+91",
    phoneNumber: phone.slice(-10),
    type: "Template",
    template: {
      name: "airen_intro_1",
      languageCode: "en",
      bodyValues: [videoUrl]
    }
  };
}

function buildIntro2Payload(phone, firstName, project) {
  return {
    countryCode: "+91",
    phoneNumber: phone.slice(-10),
    type: "Template",
    template: {
      name: "airen_intro_2",
      languageCode: "en",
      bodyValues: [
        firstName,
        project.display_name,
        project.description,
        project.configurations,
        project.brochure_url
      ]
    }
  };
}

console.log("=== Testing airen_intro_1 and airen_intro_2 payloads ===");

for (const p of AIREN_PROJECTS) {
  const intro1 = buildIntro1Payload("6265447844", p.video_url);
  assert.equal(intro1.template.name, "airen_intro_1");
  assert.equal(intro1.template.bodyValues.length, 1);
  assert.ok(intro1.template.bodyValues[0].startsWith("https://youtu.be/"));

  const intro2 = buildIntro2Payload("6265447844", "Harshit", p);
  assert.equal(intro2.template.name, "airen_intro_2");
  assert.equal(intro2.template.bodyValues.length, 5);
  assert.equal(intro2.template.bodyValues[0], "Harshit");
  assert.equal(intro2.template.bodyValues[1], p.display_name);
  assert.ok(intro2.template.bodyValues[2].length > 10, "Description present");
  assert.ok(intro2.template.bodyValues[3].includes("sqft"), "Configurations present");
  assert.ok(intro2.template.bodyValues[4].startsWith("https://"), "Brochure present");

  console.log(`[PASS] ${p.display_name}:`);
  console.log(`  Intro 1 Video: ${intro1.template.bodyValues[0]}`);
  console.log(`  Intro 2 Sizes: ${intro2.template.bodyValues[3]}`);
  console.log(`  Intro 2 Brochure: ${intro2.template.bodyValues[4]}`);
}

console.log("\nALL 8 TESTS PASSED SUCCESSFULLY!");
