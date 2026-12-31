import Link from "next/link";
import type { Metadata } from "next";
import { LOADERS, GAME_KEYS } from "@/data/all-data/manifest";
import { getCairoDateKey, shiftDateKey } from "@/data/all-data/utils/date";
import { siteSocialImages, absoluteUrl, buildBreadcrumbJsonLd } from "@/lib/seo";

const archiveLinks = [
  { label: "Wordle", href: "/games/wordle" },
  { label: "Connections", href: "/games/connections" },
  { label: "Crossword", href: "/games/crossword" },
  { label: "Numbers", href: "/games/numbers" },
  { label: "Trivia", href: "/games/trivia" },
  { label: "Strands", href: "/games/strands" },
  { label: "Spelling Bee", href: "/games/spelling" },
  { label: "Waffle", href: "/games/waffle" },
  { label: "Combinations", href: "/games/combinations" },
];

export const metadata: Metadata = {
  title: "Daily Puzzle Archive — All 9 Games",
  description:
    "Browse every daily puzzle category on Tasally — Wordle, Connections, Crossword, Numbers, Trivia, Strands, Spelling Bee, Waffle, and Combinations. Continue your streak today.",
  alternates: {
    canonical: "/daily-puzzle-archive",
  },
  keywords: [
    "daily puzzle archive",
    "puzzle of the day",
    "daily brain games",
    "wordle today",
  ],
  openGraph: {
    images: siteSocialImages,
    title: "Daily Puzzle Archive | Tasally",
    description:
      "Browse every daily puzzle category on Tasally and continue your streak.",
    url: absoluteUrl("/daily-puzzle-archive"),
  },
  twitter: {
    images: siteSocialImages,
    card: "summary_large_image",
    title: "Daily Puzzle Archive | Tasally",
    description:
      "Browse every daily puzzle category on Tasally and continue your streak.",
  },
};

const publishedDates = [...new Set(GAME_KEYS.flatMap(game => Object.keys(LOADERS[game].getAllGameData())))].sort();

function unavailableRanges(asOf: string) {
  const released = new Set(publishedDates.filter(date => date <= asOf));
  const first = released.values().next().value;
  if (!first) return [];
  const ranges: Array<{ first: string; last: string }> = [];
  for (let day = first; day <= asOf; day = shiftDateKey(day, 1)) {
    if (released.has(day)) continue;
    const previous = ranges.at(-1);
    if (previous && shiftDateKey(previous.last, 1) === day) previous.last = day;
    else ranges.push({ first: day, last: day });
  }
  return ranges;
}

export default function DailyPuzzleArchivePage() {
  const gaps = unavailableRanges(getCairoDateKey());
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Daily Puzzle Archive", path: "/daily-puzzle-archive" },
  ]);
  const itemListJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Daily Puzzle Archive",
    itemListElement: archiveLinks.map((link, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: link.label,
      url: absoluteUrl(link.href),
    })),
  };

  return (
    <div className="mx-auto min-h-screen max-w-5xl px-4 py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListJsonLd) }}
      />

      <h1 className="text-4xl font-bold text-foreground">Daily Puzzle Archive</h1>
      <p className="mt-4 text-muted-foreground">
        Use this page as a single navigation hub for all daily puzzle categories. Each game route
        loads the latest puzzle and supports repeat practice where available.
      </p>

      {gaps.length > 0 && (
        <section className="mt-6 rounded-xl border border-border bg-card p-4" aria-labelledby="archive-gaps">
          <h2 id="archive-gaps" className="font-semibold">Archive gaps</h2>
          <p className="mt-1 text-sm text-muted-foreground">The shared daily archive has no published entries for these Cairo dates. Some games keep older puzzles in their own archives.</p>
          <ul className="mt-2 space-y-1 text-sm">
            {gaps.map(({ first, last }) => (
              <li key={first}>
                <time dateTime={first}>{first}</time>
                {first !== last && <> to <time dateTime={last}>{last}</time></>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        {archiveLinks.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="rounded-xl border border-border bg-card px-4 py-3 text-sm hover:bg-background"
          >
            {link.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
