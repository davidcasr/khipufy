import type { Metadata } from "next";
import { getLocale, getText } from "@/i18n/request";
import { fontClasses } from "@/lib/fonts";
import { siteUrl } from "@/lib/site";
import "@/styles/tokens.css";
import "@/styles/app.css";

export async function generateMetadata(): Promise<Metadata> {
  const { meta } = await getText();
  return { metadataBase: new URL(siteUrl), title: meta.title, description: meta.description };
}

export default async function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang={await getLocale()} className={fontClasses}>
      <body>{children}</body>
    </html>
  );
}
