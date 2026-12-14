import { titleOf, type PageProps } from "@/components/app/page-meta";
import { ImpactScreen } from "@/components/app/screens/impact";

export const generateMetadata = () => titleOf("impact", "demo-bank");

export default async function Page({ searchParams }: PageProps) {
  return <ImpactScreen demo="demo-bank" query={await searchParams} />;
}
