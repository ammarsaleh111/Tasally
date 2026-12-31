import type { MetadataRoute } from "next";
import { publicRoutes } from "@/lib/public-routes";
import { absoluteUrl } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  return publicRoutes.map(path => ({
    url: absoluteUrl(path),
    ...(path === "/" && { images: [absoluteUrl("/opengraph-image.png")] }),
  }));
}
