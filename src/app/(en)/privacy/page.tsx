import { landingMetadata } from "@/components/landing/document";
import { Privacy } from "@/components/landing/privacy";
import { getDictionary } from "@/i18n";

export const metadata = landingMetadata("en", { path: "/privacy", title: getDictionary("en").privacy.title });

export default function Page() {
  return <Privacy locale="en" />;
}
