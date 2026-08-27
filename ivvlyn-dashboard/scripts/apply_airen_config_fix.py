import json
import urllib.request
from pathlib import Path

env = {}
p = Path("ivvlyn-dashboard/.env.local")
if p.is_file():
    for line in p.read_text().splitlines():
        if "=" in line and not line.strip().startswith("#"):
            k, v = line.split("=", 1)
            env[k.strip()] = v.strip().strip('"')

base = env["N8N_BASE_URL"].rstrip("/")
key = env["N8N_API_KEY"]

url = f"{base}/api/v1/workflows/xe7QYDX1kCo32pxg"
req = urllib.request.Request(url, headers={"X-N8N-API-KEY": key})
with urllib.request.urlopen(req) as r:
    wf = json.loads(r.read())

nodes = {n["name"]: n for n in wf.get("nodes", [])}

# 1. Patch Claude - Enhanced Vaani Reply
claude_node = nodes["Claude - Enhanced Vaani Reply"]
for param in claude_node["parameters"]["bodyParameters"]["parameters"]:
    if param["name"] == "system":
        val = param["value"]
        # Fix any missing '+' in Salesperson contact
        val = val.replace(
            "'\nSalesperson contact: When confirming a site visit, ALWAYS include the salesperson FULL NAME from CRM snapshot '\n    '(Salesperson name field)",
            "'\nSalesperson contact: When confirming a site visit, ALWAYS include the salesperson FULL NAME from CRM snapshot ' +\n    '(Salesperson name field)"
        )
        val = val.replace(
            "'\nSalesperson contact: When confirming a site visit, ALWAYS include the salesperson FULL NAME from CRM snapshot '\n    \"(Salesperson name field)",
            "'\nSalesperson contact: When confirming a site visit, ALWAYS include the salesperson FULL NAME from CRM snapshot ' +\n    \"(Salesperson name field)"
        )
        # Add project configuration ground truth rule
        if "Project configurations & size accuracy (MANDATORY)" not in val:
            size_rule = (
                "\\nProject configurations & size accuracy (MANDATORY): Always use the exact plot sizes and configurations provided in the CRM snapshot / Supabase project catalog. "
                "Never invent or hallucinate plot sizes (e.g. NEVER quote fake small sizes like 100-500 sq ft). "
                "For Safal Garden City the plots are 800–2,000 sq ft; for Akashneem Palms 800–1,200 sq ft; for Safal Repose 3,600–5,500 sq ft; for Airen Woodlands 5,000+ sq ft; for Safal Vrindavan 1,200–2,100 sq ft; for Keshav Park Ext 600–700 sq ft; for Sumeru Hills 800–1,200 sq ft; for Akashneem Vara 800–1,150 sq ft. "
                "When mentioning plot sizes to the customer, quote the exact range from Supabase.' +"
            )
            val = val.replace(
                "'\nLanguage quality: Use natural Hindi/Hinglish grammar.",
                size_rule + "\n    '\\nLanguage quality: Use natural Hindi/Hinglish grammar."
            )
        param["value"] = val
        print("Patched Claude system prompt!")

    if param["name"] == "messages":
        val = param["value"]
        if "primary_configurations" not in val and "'Primary project: ' +" in val:
            val = val.replace(
                "'Primary project: ' + String(lead.primary_project_name || '') + '\\n' +",
                "'Primary project: ' + String(lead.primary_project_name || '') + '\\n' +\n"
                "    'Project configurations (STRICT size ground truth from Supabase): ' + String(lead.primary_configurations || lead.configurations || '') + '\\n' +\n"
                "    'Project description: ' + String(lead.primary_description || lead.description || '') + '\\n' +\n"
                "    'All Airen Projects & Configurations (live from Supabase):\\n' + String(lead.all_projects_catalog || '') + '\\n' +"
            )
            param["value"] = val
            print("Patched Claude messages snapshot!")

# 2. Patch Enrich Reply Salesperson
if "Enrich Reply Salesperson" in nodes:
    enrich_code = nodes["Enrich Reply Salesperson"]["parameters"]["jsCode"]
    if "all_projects_catalog" not in enrich_code:
        catalog_logic = """
const allProjectsCatalog = (Array.isArray(list) ? list : []).map((p, idx) => {
  const dname = p.display_name || p.name;
  const conf = p.configurations ? `Configurations: ${p.configurations}` : 'Plotted residential community';
  const loc = p.location_text ? `Location: ${p.location_text.trim()}` : '';
  const desc = p.description ? `Details: ${p.description.trim()}` : '';
  return `${idx + 1}) ${dname} — ${conf} | ${loc} | ${desc}`.trim();
}).join('\\n');

return [{ json: {
  ...lead,
  primary_project_name: projName,
  primary_configurations: String(matched?.configurations || lead.primary_configurations || lead.configurations || '').trim(),
  primary_description: String(matched?.description || lead.primary_description || lead.description || '').trim(),
  all_projects_catalog: allProjectsCatalog,"""

        enrich_code = enrich_code.replace(
            "return [{ json: {\n  ...lead,\n  primary_project_name: projName,",
            catalog_logic
        )
        nodes["Enrich Reply Salesperson"]["parameters"]["jsCode"] = enrich_code
        print("Patched Enrich Reply Salesperson!")

# Deploy to n8n
payload = {
    "name": wf["name"],
    "nodes": wf["nodes"],
    "connections": wf["connections"],
    "staticData": wf.get("staticData"),
    "settings": {
        "executionOrder": (wf.get("settings") or {}).get("executionOrder", "v1")
    },
}
req2 = urllib.request.Request(
    url,
    data=json.dumps(payload).encode("utf-8"),
    headers={"X-N8N-API-KEY": key, "Content-Type": "application/json"},
    method="PUT"
)
with urllib.request.urlopen(req2) as resp:
    res = json.loads(resp.read())
    print("Successfully deployed to xe7QYDX1kCo32pxg at:", res.get("updatedAt"))
