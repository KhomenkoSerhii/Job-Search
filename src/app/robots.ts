import type { MetadataRoute } from "next";

// The app is private (src/proxy.ts): ask crawlers to stay out entirely.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
