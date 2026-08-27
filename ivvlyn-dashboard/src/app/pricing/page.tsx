import type { Metadata } from "next";
import JsonLd from "@/components/marketing/JsonLd";
import MarketingHtmlPage from "@/components/marketing/MarketingHtmlPage";
import { createBreadcrumbJsonLd, pricingJsonLd } from "@/lib/marketing/json-ld";
import { createMarketingMetadata, siteUrl } from "@/lib/marketing/seo";

export const metadata: Metadata = createMarketingMetadata({
  title: "Pricing — Vaani AI Sales Employee",
  description:
    "Vaani AI sales employee pricing for real estate businesses in India. Flexible plans based on lead volume. Setup by Ivvlin team. Live in 7 days.",
  path: "/pricing",
  keywords: ["AI automation pricing India", "WhatsApp bot pricing"],
});

export default function PricingPage() {
  const breadcrumbData = createBreadcrumbJsonLd([
    { name: "Home", url: `${siteUrl}/` },
    { name: "Pricing", url: `${siteUrl}/pricing` },
  ]);

  return (
    <>
      <JsonLd id="pricing-breadcrumb-jsonld" data={breadcrumbData} />
      <JsonLd id="pricing-product-jsonld" data={pricingJsonLd} />
      <MarketingHtmlPage page="pricing" />
    </>
  );
}
