import type { MetadataRoute } from "next";
import { privateRoutes, publicRoutes } from "@/lib/public-routes";
import { absoluteUrl, isProductionDeploy, siteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: isProductionDeploy
      ? { userAgent: "*", allow: publicRoutes.filter(path => path !== "/").map(path => `${encodeURI(path)}$`), disallow: privateRoutes }
      : { userAgent: "*", disallow: "/" },
    sitemap: absoluteUrl("/sitemap.xml"),
    ...(isProductionDeploy && { host: siteUrl }),
  };
}
