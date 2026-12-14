import { SitePage, sitePageMetadata } from "@/components/landing/site-page";

export const metadata = sitePageMetadata("es", "security");

export default function Page() {
  return <SitePage locale="es" page="security" />;
}
