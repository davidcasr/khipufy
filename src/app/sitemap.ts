import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";
import { SITE_PAGES } from "@/lib/site-pages";

export default function sitemap(): MetadataRoute.Sitemap {
  const page = (path: string) => {
    const languages = { en: `${siteUrl}${path || "/"}`, es: `${siteUrl}/es${path}` };
    return Object.values(languages).map((url) => ({ url, alternates: { languages } }));
  };
  return [...["", ...Object.values(SITE_PAGES), "/privacy"].flatMap(page), { url: `${siteUrl}/app/demo` }];
}
