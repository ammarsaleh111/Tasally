import HomePageClient from "./HomePageClient";
import {
  siteSocialImages,
  absoluteUrl,
  buildBreadcrumbJsonLd,
  buildOrganizationJsonLd,
  buildWebSiteJsonLd,
  buildSoftwareAppJsonLd,
  buildWebPageJsonLd,
  siteDescription,
} from "@/lib/seo";

export const metadata = {
  title: "Tasally — Daily Wordle, Connections & Crossword",
  description:
    "Find a new puzzle to play every day. Play six games free or join Tasally Premium for private groups, Mini Crossword, Strands and Spelling Bee.",
  alternates: {
    canonical: "/",
    languages: { en: "/", ar: "/تسالي", "x-default": "/" },
  },
  openGraph: {
    images: siteSocialImages,
    title: "Tasally — Daily Wordle, Connections & Crossword",
    description:
      "Play six free daily puzzles. Tasally Premium adds private groups, Mini Crossword, Strands and Spelling Bee.",
    url: absoluteUrl("/"),
  },
  twitter: {
    images: siteSocialImages,
    card: "summary_large_image",
    title: "Tasally — Daily Wordle, Connections & Crossword",
    description:
      "Play six free daily puzzles. Tasally Premium adds private groups, Mini Crossword, Strands and Spelling Bee.",
  },
};

export default function HomePage() {
  const nodes = [
    buildOrganizationJsonLd(),
    buildWebSiteJsonLd(),
    buildBreadcrumbJsonLd([{ name: "Home", path: "/" }]),
    buildSoftwareAppJsonLd(),
    buildWebPageJsonLd({
      name: "Tasally Home",
      description: siteDescription,
      path: "/",
      inLanguage: "en",
    }),
  ];
  const graph = nodes.map(({ "@context": context, ...node }) => node);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\u003c"),
        }}
      />
      <HomePageClient />
    </>
  );
}
