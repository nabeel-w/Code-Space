import type { MetadataRoute } from "next";
import { appUrl } from "@/env";

export default function robots(): MetadataRoute.Robots {
  return {
    // Search engines and AI assistants are both welcome on the public pages.
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/workspace", "/usage"] },
    sitemap: new URL("/sitemap.xml", appUrl()).href,
  };
}
