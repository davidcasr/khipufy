import { landingMetadata } from "@/components/landing/document";
import { Privacy } from "@/components/landing/privacy";

export const metadata = landingMetadata("en", "/privacy");

export default function Page() {
  return <Privacy locale="en" />;
}
