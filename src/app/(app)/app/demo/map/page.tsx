import { titleOf, type PageProps } from "@/components/app/page-meta";
import { MapScreen } from "@/components/app/screens/map";

export const generateMetadata = () => titleOf("map", "demo");

export default async function Page({ searchParams }: PageProps) {
  return <MapScreen demo="demo" query={await searchParams} />;
}
