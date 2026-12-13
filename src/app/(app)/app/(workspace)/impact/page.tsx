import { titleOf, type PageProps } from "@/components/app/page-meta";
import { ImpactScreen } from "@/components/app/screens/impact";

export const generateMetadata = () => titleOf("impact", false);

export default async function Page({ searchParams }: PageProps) {
  return <ImpactScreen demo={false} query={await searchParams} />;
}
