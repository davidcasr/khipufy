import { titleOf, type PageProps } from "@/components/app/page-meta";
import { ImpactScreen } from "@/components/app/screens/impact";

export const generateMetadata = () => titleOf("impact", true);

export default async function Page({ searchParams }: PageProps) {
  return <ImpactScreen demo={true} query={await searchParams} />;
}
