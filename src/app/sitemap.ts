import type { MetadataRoute } from "next";
import { appUrl } from "@/env";
import { PAGE_KINDS, pagePath } from "@/lib/pages";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", ...PAGE_KINDS.map(pagePath), "/support", "/privacy", "/terms"].map((path) => ({
    url: new URL(path, appUrl()).href,
  }));
}
