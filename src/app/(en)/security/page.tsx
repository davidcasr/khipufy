import { SitePage, sitePageMetadata } from "@/components/landing/site-page";

export const metadata = sitePageMetadata("en", "security");

export default function Page() {
  return <SitePage locale="en" page="security" />;
}
