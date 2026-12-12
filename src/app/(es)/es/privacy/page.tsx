import { landingMetadata } from "@/components/landing/document";
import { Privacy } from "@/components/landing/privacy";

export const metadata = landingMetadata("es", "/privacy");

export default function Page() {
  return <Privacy locale="es" />;
}
