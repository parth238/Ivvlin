import type { Metadata } from "next";
import JsonLd from "@/components/marketing/JsonLd";
import MarketingHtmlPage from "@/components/marketing/MarketingHtmlPage";
import { createBreadcrumbJsonLd } from "@/lib/marketing/json-ld";
import { createMarketingMetadata, siteUrl } from "@/lib/marketing/seo";

export const metadata: Metadata = createMarketingMetadata({
  title: "About — AI Automation Agency India",
  description:
    "Ivvlin is an AI automation agency from India building AI employees for businesses. Meet the team behind Vaani — the AI sales employee for real estate.",
  path: "/about",
  keywords: ["Ivvlin AI agency Bhopal"],
});

export default function AboutPage() {
  const breadcrumbData = createBreadcrumbJsonLd([
    { name: "Home", url: `${siteUrl}/` },
    { name: "About", url: `${siteUrl}/about` },
  ]);

  return (
    <>
      <JsonLd id="about-breadcrumb-jsonld" data={breadcrumbData} />
      <MarketingHtmlPage page="about" />
    </>
  );
}
