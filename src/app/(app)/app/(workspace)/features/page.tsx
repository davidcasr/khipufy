import { titleOf, type PageProps } from "@/components/app/page-meta";
import { FeaturesScreen } from "@/components/app/screens/features";

export const generateMetadata = () => titleOf("features", false);

export default async function Page({ searchParams }: PageProps) {
  return <FeaturesScreen demo={false} query={await searchParams} />;
}
