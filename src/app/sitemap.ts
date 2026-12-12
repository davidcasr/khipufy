import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const page = (path: string) => {
    const languages = { en: `${siteUrl}${path || "/"}`, es: `${siteUrl}/es${path}` };
    return Object.values(languages).map((url) => ({ url, alternates: { languages } }));
  };
  return [...page(""), ...page("/privacy"), { url: `${siteUrl}/app/demo` }];
}
