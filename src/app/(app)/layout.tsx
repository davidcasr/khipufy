import type { Metadata } from "next";
import { getLocale, getText } from "@/i18n/request";
import { fontClasses } from "@/lib/fonts";
import { siteUrl } from "@/lib/site";
import { socialImage } from "@/lib/social-image";
import { getTheme } from "@/lib/theme";
import "@/styles/tokens.css";
import "@/styles/controls.css";
import "@/styles/app.css";
import "@/styles/workspace.css";

export async function generateMetadata(): Promise<Metadata> {
  const { meta } = await getText();
  const images = [socialImage(await getLocale())];
  // Without a title or description here, each page's own ones are used.
  return {
    metadataBase: new URL(siteUrl),
    title: meta.title,
    description: meta.description,
    openGraph: { type: "website", siteName: "Khipufy", images },
    twitter: { card: "summary_large_image", images },
  };
}

export default async function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang={await getLocale()} data-theme={await getTheme()} className={fontClasses}>
      <body>{children}</body>
    </html>
  );
}
