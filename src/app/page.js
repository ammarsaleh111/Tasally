import HomePageClient from "./HomePageClient";
import {
  absoluteUrl,
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildSoftwareAppJsonLd,
  buildWebPageJsonLd,
  siteDescription,
} from "@/lib/seo";
import { homeFaqs } from "@/content/faqs";

export const metadata = {
  title: "Tasally (تسالي) — Daily Wordle, Connections & Mini Crossword Games",
  description:
    "Find a new puzzle to play every day. Play six games free or join Tasally Premium for private groups, Mini Crossword, Strands and Spelling Bee.",
  alternates: {
    canonical: "/",
    languages: {
      en: "/",
      ar: "/تسالي",
      "x-default": "/",
    },
  },
  openGraph: {
    title: "Tasally (تسالي) — Daily Wordle, Connections & Mini Crossword Games",
    description:
      "Play six free daily puzzles. Tasally Premium adds private groups, Mini Crossword, Strands and Spelling Bee.",
    url: absoluteUrl("/"),
  },
  twitter: {
    card: "summary_large_image",
    title: "Tasally (تسالي) — Daily Wordle, Connections & Mini Crossword Games",
    description:
      "Play six free daily puzzles. Tasally Premium adds private groups, Mini Crossword, Strands and Spelling Bee.",
  },
};

export default function HomePage() {
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([{ name: "Home", path: "/" }]);
  const softwareAppJsonLd = buildSoftwareAppJsonLd();
  const faqJsonLd = buildFaqJsonLd(homeFaqs);
  const webPageJsonLd = buildWebPageJsonLd({
    name: "Tasally Home",
    description: siteDescription,
    path: "/",
    inLanguage: "en",
  });
  const homePageJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Tasally — Free Daily Puzzle & Brain Games Online",
    description: siteDescription,
    url: absoluteUrl("/"),
    about: [
      "Word games",
      "Crossword puzzles",
      "Trivia quizzes",
      "Math puzzles",
      "Daily brain challenges",
      "Spelling Bee",
      "Word search",
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(homePageJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareAppJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webPageJsonLd) }}
      />
      <HomePageClient />
    </>
  );
}

