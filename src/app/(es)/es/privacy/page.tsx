import { landingMetadata } from "@/components/landing/document";
import { Privacy } from "@/components/landing/privacy";
import { getDictionary } from "@/i18n";

export const metadata = landingMetadata("es", { path: "/privacy", title: getDictionary("es").privacy.title });

export default function Page() {
  return <Privacy locale="es" />;
}
