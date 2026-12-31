import type { Metadata } from "next";
import type { ReactNode } from "react";
import { siteSocialImages, absoluteUrl } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Theme Settings",
  description:
    "Explore seasonal themes, visual styles, and event skins in Tasally.",
  alternates: {
    canonical: "/themes",
  },
  openGraph: {
    images: siteSocialImages,
    title: "Themes | Tasally",
    description:
      "Customize game appearance with seasonal styles and event themes.",
    url: absoluteUrl("/themes"),
  },
  twitter: {
    images: siteSocialImages,
    title: "Themes | Tasally",
    description:
      "Customize game appearance with seasonal styles and event themes.",
  },
};

export default function ThemesLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
