import { titleOf, type PageProps } from "@/components/app/page-meta";
import { MapScreen } from "@/components/app/screens/map";

export const generateMetadata = () => titleOf("map", false);

export default async function Page({ searchParams }: PageProps) {
  return <MapScreen demo={false} query={await searchParams} />;
}
