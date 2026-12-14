import { titleOf, type PageProps } from "@/components/app/page-meta";
import { ExpertsScreen } from "@/components/app/screens/experts";

export const generateMetadata = () => titleOf("experts", "demo-bank");

export default async function Page({ searchParams }: PageProps) {
  return <ExpertsScreen demo="demo-bank" query={await searchParams} />;
}
