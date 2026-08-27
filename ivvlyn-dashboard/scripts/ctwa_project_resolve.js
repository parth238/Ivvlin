/** Shared CTWA → canonical SSP project display name (used in n8n Code nodes). */
function resolveCtwaProjectDisplay(lead) {
  const msg = String((lead && (lead.message || lead.message_body || lead.text)) || "").trim();
  const hintRaw = String(
    (lead && (lead.primary_project_name || lead.property_interest || lead.ad_project)) || "",
  ).trim();
  const low = msg.toLowerCase();
  const isGarbage = (s) => {
    const t = String(s || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
    return !t || /^(yes|no|shop|shops|flat|flats|indore|city)$/.test(t);
  };
  const hint = isGarbage(hintRaw) ? "" : hintRaw;
  const slugMap = {
    miracle: "Miracle",
    marina: "Marina",
    onestreet: "One Street",
    grandvirasat: "Virasat A",
    virasat: "Virasat A",
    grandriyasat: "Riyasat Mahal",
    riyasat: "Riyasat Mahal",
    riyasatmahal: "Riyasat Mahal",
    riyasatkahal: "Riyasat Mahal",
    kingestatemaharaja: "Maharaja",
    maharaja: "Maharaja",
    oraclecity: "Oracle City",
    oracle: "Oracle City",
    luxuria: "Luxuria B",
    brokersform: "Brokers Form",
  };
  const hashRe = /#([a-z0-9][a-z0-9 _-]*)/gi;
  let hash;
  while ((hash = hashRe.exec(low))) {
    const tag = hash[1].replace(/[^a-z0-9]/g, "");
    if (slugMap[tag]) return slugMap[tag];
  }
  const im = low.match(/(?:interested|intrested)\s+in\s+([^,#.\n]+)/i);
  if (im) {
    const chunk = im[1].trim().toLowerCase();
    if (!isGarbage(chunk)) {
      if (chunk.includes("one street") || chunk.includes("onestreet")) return "One Street";
      if (
        chunk.includes("riyasat mahal") ||
        chunk.includes("grand riyasat") ||
        (chunk.includes("riyasat") && !chunk.includes("virasat"))
      )
        return "Riyasat Mahal";
      if (chunk.includes("king estate") || chunk.includes("maharaja")) return "Maharaja";
      if (chunk.includes("grand virasat") || chunk.includes("virasat")) return "Virasat A";
      if (chunk.includes("oracle")) return "Oracle City";
      if (chunk.includes("marina")) return "Marina";
      if (chunk.includes("miracle")) return "Miracle";
      if (chunk.includes("luxuria")) return "Luxuria B";
      if (chunk.includes("broker")) return "Brokers Form";
    }
  }
  if (/grand\s*riyasat|\briyasat\b/.test(low) && !/maharaja|king\s*estate|virasat/.test(low))
    return "Riyasat Mahal";
  if (/king\s*estate|maharaja/.test(low)) return "Maharaja";
  if (/grand\s*virasat|\bvirasat\b/.test(low)) return "Virasat A";
  if (/oracle\s*city|\boracle\b/.test(low)) return "Oracle City";
  if (/one\s*street|onestreet|\blig\b/.test(low)) return "One Street";
  if (/navlakha/.test(low) && /\b(shop|shops|commercial)\b/.test(low)) return "Miracle";
  if (/\bmiracle\b|navlakha/.test(low)) return "Miracle";
  if (/\bbroker|channel\s*partner|dealer/.test(low)) return "Brokers Form";
  if (hint) {
    const h = hint.toLowerCase();
    if (h.includes("miracle")) return "Miracle";
    if (h.includes("marina")) return "Marina";
    if (h.includes("one street") || h.includes("onestreet")) return "One Street";
    if (h.includes("grand riyasat") || h.includes("riyasat mahal") || (h.includes("riyasat") && !h.includes("virasat")))
      return "Riyasat Mahal";
    if (h.includes("king estate") || h.includes("maharaja")) return "Maharaja";
    if (h.includes("grand virasat") || h.includes("virasat")) return "Virasat A";
    if (h.includes("oracle")) return "Oracle City";
    if (h.includes("luxuria")) return "Luxuria B";
    if (h.includes("broker")) return "Brokers Form";
    return hint;
  }
  return "";
}
