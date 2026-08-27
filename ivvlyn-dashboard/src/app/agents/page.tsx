import type { Metadata } from "next";
import JsonLd from "@/components/marketing/JsonLd";
import MarketingHtmlPage from "@/components/marketing/MarketingHtmlPage";
import { agentsFaqJsonLd, createBreadcrumbJsonLd } from "@/lib/marketing/json-ld";
import { createMarketingMetadata, siteUrl } from "@/lib/marketing/seo";

export const metadata: Metadata = createMarketingMetadata({
  title: "Vaani — AI Sales Employee for Real Estate",
  description:
    "Vaani is IVVLIN's AI sales employee for real estate. She responds to every lead in under 60 seconds, speaks Hindi & Hinglish, scores leads 0–100, books site visits, and follows up for 14 days — 24/7, no holidays.",
  path: "/agents",
  keywords: [
    "AI real estate agent India",
    "WhatsApp lead automation",
    "real estate chatbot India",
  ],
});

export default function AgentsPage() {
  const breadcrumbData = createBreadcrumbJsonLd([
    { name: "Home", url: `${siteUrl}/` },
    { name: "Agents", url: `${siteUrl}/agents` },
  ]);

  return (
    <>
      <JsonLd id="agents-faq-jsonld" data={agentsFaqJsonLd} />
      <JsonLd id="agents-breadcrumb-jsonld" data={breadcrumbData} />
      <MarketingHtmlPage page="agents" />
    </>
  );
}
