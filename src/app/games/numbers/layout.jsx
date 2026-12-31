import { siteSocialImages, absoluteUrl, buildBreadcrumbJsonLd, buildGameJsonLd, gameSeo } from "@/lib/seo";

const config = gameSeo.numbers;

export const metadata = {
  title: `Tasally ${config.name} Game — Daily & Practice Math Puzzle`,
  description: config.description,
  alternates: {
    canonical: config.path,
  },
  keywords: config.keywords,
  openGraph: {
    images: siteSocialImages,
    title: `Tasally ${config.name} Game — Daily & Practice Math Puzzle`,
    description: config.description,
    url: absoluteUrl(config.path),
  },
  twitter: {
    images: siteSocialImages,
    card: "summary_large_image",
    title: `Tasally ${config.name} Game — Daily & Practice Math Puzzle`,
    description: config.description,
  },
};

export default function Layout({ children }) {
  const gameJsonLd = buildGameJsonLd(config);
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Games", path: "/games" },
    { name: config.name, path: config.path },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(gameJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      {children}
    </>
  );
}
