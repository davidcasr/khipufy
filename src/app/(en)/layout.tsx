import { LandingDocument, landingMetadata } from "@/components/landing/document";
import "@/styles/tokens.css";
import "@/styles/controls.css";
import "@/styles/landing.css";

export const metadata = landingMetadata("en");

export default function Layout({ children }: { children: React.ReactNode }) {
  return <LandingDocument locale="en">{children}</LandingDocument>;
}
