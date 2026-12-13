import { titleOf, type PageProps } from "@/components/app/page-meta";
import { FeaturesScreen } from "@/components/app/screens/features";

export const generateMetadata = () => titleOf("features", true);

export default async function Page({ searchParams }: PageProps) {
  return <FeaturesScreen demo={true} query={await searchParams} />;
}
