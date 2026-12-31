import { redirect } from "next/navigation";
import { premiumStatus } from "@/lib/premium";
import { siteSocialImages, absoluteUrl, buildBreadcrumbJsonLd, buildGameJsonLd, gameSeo } from "@/lib/seo";

const config = gameSeo.crossword;

export const metadata = {
  title: `Tasally ${config.name} — Daily Mini Crossword Online`,
  description: config.description,
  alternates: {
    canonical: config.path,
  },
  keywords: config.keywords,
  openGraph: {
    images: siteSocialImages,
    title: `Tasally ${config.name} — Daily Mini Crossword Online`,
    description: config.description,
    url: absoluteUrl(config.path),
  },
  twitter: {
    images: siteSocialImages,
    card: "summary_large_image",
    title: `Tasally ${config.name} — Daily Mini Crossword Online`,
    description: config.description,
  },
};

export default async function Layout({ children }) {
  if (await premiumStatus() !== "active") redirect("/premium?from=crossword");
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
