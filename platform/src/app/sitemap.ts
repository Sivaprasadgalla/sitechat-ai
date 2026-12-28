import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/email";
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/features", "/pricing", "/help", "/privacy"].map((path) => ({ url: `${appUrl()}${path}` }));
}
