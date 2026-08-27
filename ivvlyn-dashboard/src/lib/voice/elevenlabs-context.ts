export type ElevenLabsDynamicVariables = Record<string, string | number | boolean>;

type Lead = {
  lead_id: string | null; name: string | null; primary_project_id: string | null;
  primary_project_name: string | null; bhk_preference: string | null;
  size_preference: string | null; budget: string | null; loan_required: string | null;
  purchase_timeline: string | null; ai_summary: string | null;
};
type Project = {
  id: string; name: string | null; display_name: string | null; voice_context: unknown;
  salesperson_name: string | null; salesperson_phone?: string | null;
  location_text?: string | null; description?: string | null; configurations?: string | null;
  brochure_url?: string | null; map_link?: string | null;
};

function projectCard(project: Project) {
  if (project.voice_context) return typeof project.voice_context === "string" ? project.voice_context : JSON.stringify(project.voice_context);
  const lines = [
    project.display_name || project.name ? `Project: ${project.display_name || project.name}` : "",
    project.location_text ? `Location: ${project.location_text}` : "",
    project.description ? `Overview: ${project.description}` : "",
    project.configurations ? `Configurations: ${project.configurations}` : "",
    project.map_link ? `Map: ${project.map_link}` : "",
    project.brochure_url ? `Brochure: ${project.brochure_url}` : "",
  ].filter(Boolean);
  return lines.length ? lines.join("\n") : "No approved project facts are available. Offer an advisor callback for project-specific questions.";
}

/** These variables are issued only after client + lead + locked project checks. */
export function buildElevenLabsDynamicVariables(input: { lead: Lead; project: Project; toolToken: string }): ElevenLabsDynamicVariables {
  const { lead, project } = input;
  return {
    lead_id: lead.lead_id || "",
    customer_name: lead.name || "",
    project_id: project.id,
    project_name: project.display_name || project.name || "this project",
    project_card: projectCard(project),
    known_bhk: lead.bhk_preference || "",
    known_size: lead.size_preference || "",
    known_budget: lead.budget || "",
    known_loan_required: lead.loan_required || "",
    known_timeline: lead.purchase_timeline || "",
    previous_summary: lead.ai_summary || "",
    salesperson_name: project.salesperson_name || "",
    salesperson_phone: project.salesperson_phone || "",
    voice_tool_token: input.toolToken,
  };
}
