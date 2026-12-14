import { titleOf, type PageProps } from "@/components/app/page-meta";
import { FeaturesScreen } from "@/components/app/screens/features";

export const generateMetadata = () => titleOf("features", "demo-bank");

export default async function Page({ searchParams }: PageProps) {
  return <FeaturesScreen demo="demo-bank" query={await searchParams} />;
}
