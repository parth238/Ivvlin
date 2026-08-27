export const homeJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://ivvlin.com/#organization",
      name: "Ivvlin",
      alternateName: ["Ivvlyn", "ivvlin", "IVVLIN"],
      url: "https://ivvlin.com",
      logo: {
        "@type": "ImageObject",
        url: "https://ivvlin.com/assets/ivvlyn-logo.png",
      },
      image: "https://ivvlin.com/assets/ivvlyn-logo.png",
      contactPoint: {
        "@type": "ContactPoint",
        email: "founder@ivvlin.com",
        contactType: "customer support",
        areaServed: "IN",
        availableLanguage: ["en", "hi"],
      },
      areaServed: ["India", "Mumbai", "Pune", "Delhi NCR", "Bangalore", "Hyderabad", "Ahmedabad"],
      knowsAbout: [
        "Real Estate AI Automation",
        "WhatsApp Lead Qualification",
        "Autonomous AI Sales Employees",
        "Site Visit Booking Automation",
        "Real Estate CRM Integration",
      ],
      sameAs: [
        "https://www.linkedin.com/company/ivvlin",
        "https://x.com/ivvlin",
        "https://github.com/ivvlin",
      ],
    },
    {
      "@type": "WebPage",
      "@id": "https://ivvlin.com/#webpage",
      url: "https://ivvlin.com",
      name: "Ivvlin — Autonomous AI Employees & Lead Conversion Agency",
      primaryImageOfPage: {
        "@type": "ImageObject",
        "@id": "https://ivvlin.com/#primaryimage",
        url: "https://ivvlin.com/assets/ivvlyn-logo.png",
      },
    },
    {
      "@type": "WebSite",
      "@id": "https://ivvlin.com/#website",
      url: "https://ivvlin.com",
      name: "Ivvlin",
      publisher: { "@id": "https://ivvlin.com/#organization" },
      potentialAction: {
        "@type": "SearchAction",
        target: "https://ivvlin.com/?s={search_term_string}",
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@type": "SoftwareApplication",
      name: "Vaani by Ivvlin",
      applicationCategory: "BusinessApplication",
      operatingSystem: "WhatsApp, Web",
      description:
        "India's premier AI sales employee for real estate developers & brokers. Responds to leads in under 60 seconds, speaks Hindi & Hinglish, qualifies buyer intent, books site visits, and follows up for 14 days 24/7.",
      featureList: [
        "Under 60-second instant lead response",
        "14-day multi-channel automated follow-up",
        "Multilingual voice & text in Hindi, Hinglish, & English",
        "Automatic lead scoring (0 to 100)",
        "Direct CRM sync & 9 AM daily WhatsApp briefing",
      ],
      offers: {
        "@type": "Offer",
        url: "https://ivvlin.com/pricing",
        priceCurrency: "INR",
        eligibleRegion: "IN",
      },
      provider: { "@id": "https://ivvlin.com/#organization" },
    },
  ],
};

export const agentsFaqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: [
    {
      "@type": "Question",
      name: "Do I need to do anything to set this up?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "No. Ivvlin handles the entire setup. You don't need any technical knowledge. We connect Vaani to your WhatsApp, website, and property portals. Usually takes 5-7 days. Then she's live.",
      },
    },
    {
      "@type": "Question",
      name: "Will it sound like a bot to my leads?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "No. Vaani is powered by advanced AI that writes like a real person. She uses the lead's name, references what they asked, and replies naturally. Most leads don't know they're talking to AI unless you tell them.",
      },
    },
    {
      "@type": "Question",
      name: "What happens when a lead wants to speak to a real person?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Vaani detects when a lead is ready for a human and immediately notifies your sales team with a full summary of the conversation. The handover is smooth — your team picks up right where Vaani left off.",
      },
    },
    {
      "@type": "Question",
      name: "Which property portals does it work with?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "MagicBricks, 99acres, Housing.com, NoBroker, Facebook & Instagram Lead Ads, and your own website.",
      },
    },
    {
      "@type": "Question",
      name: "What language does Vaani speak?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Hindi, Hinglish (mix of Hindi and English), and English. She automatically detects which language the lead uses and replies in the same way. No setup needed.",
      },
    },
    {
      "@type": "Question",
      name: "How long is the follow-up period?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "14 days. Vaani sends 6 messages across different channels over 14 days. If the lead replies at any point, she responds immediately and the sequence adjusts.",
      },
    },
    {
      "@type": "Question",
      name: "What does the morning briefing look like?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "A WhatsApp message your team gets at 9 AM every day showing: hot leads to call, today's site visits, leads who replied overnight, and new leads since yesterday.",
      },
    },
    {
      "@type": "Question",
      name: "What if I already have a CRM?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "We can connect to most CRMs. If you don't have one, Vaani comes with a simple built-in lead tracker that your team can access anytime.",
      },
    },
  ],
};

export function createBreadcrumbJsonLd(items: { name: string; url: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export const serviceJsonLd = {
  "@context": "https://schema.org",
  "@type": "Service",
  serviceType: "Real Estate AI Automation & Lead Qualification",
  provider: {
    "@type": "Organization",
    "@id": "https://ivvlin.com/#organization",
    name: "Ivvlin",
    alternateName: ["Ivvlyn", "ivvlin", "IVVLIN"],
    url: "https://ivvlin.com",
    sameAs: [
      "https://www.linkedin.com/company/ivvlin",
      "https://x.com/ivvlin",
      "https://github.com/ivvlin",
    ],
  },
  areaServed: {
    "@type": "Country",
    name: "India",
  },
  description:
    "Autonomous AI sales employee service for real estate developers & brokers in India. Instant 60-second WhatsApp lead response, voice call qualification, site visit booking, and 14-day follow-up automation.",
  hasOfferCatalog: {
    "@type": "OfferCatalog",
    name: "Real Estate AI Services",
    itemListElement: [
      {
        "@type": "Offer",
        itemOffered: {
          "@type": "Service",
          name: "Vaani AI Sales Employee",
          description: "24/7 autonomous real estate lead qualification and site visit booking.",
        },
      },
    ],
  },
};

export const pricingJsonLd = {
  "@context": "https://schema.org",
  "@type": "Product",
  name: "Vaani AI Sales Employee Subscription Plans",
  description: "Flexible monthly lead automation packages for Indian real estate developers and brokers.",
  brand: {
    "@type": "Brand",
    "@id": "https://ivvlin.com/#organization",
    name: "Ivvlin",
    alternateName: ["Ivvlyn", "ivvlin", "IVVLIN"],
    url: "https://ivvlin.com",
    sameAs: [
      "https://www.linkedin.com/company/ivvlin",
      "https://x.com/ivvlin",
      "https://github.com/ivvlin",
    ],
  },
  offers: {
    "@type": "AggregateOffer",
    priceCurrency: "INR",
    lowPrice: "15000",
    highPrice: "95000",
    offerCount: "3",
    offers: [
      {
        "@type": "Offer",
        name: "Starter Builder Plan",
        priceCurrency: "INR",
        url: "https://ivvlin.com/pricing",
      },
      {
        "@type": "Offer",
        name: "Pro Developer Plan",
        priceCurrency: "INR",
        url: "https://ivvlin.com/pricing",
      },
      {
        "@type": "Offer",
        name: "Enterprise Multi-Project Plan",
        priceCurrency: "INR",
        url: "https://ivvlin.com/pricing",
      },
    ],
  },
};
