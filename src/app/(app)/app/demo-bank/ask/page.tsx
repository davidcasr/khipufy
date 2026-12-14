import { titleOf, type PageProps } from "@/components/app/page-meta";
import { AskScreen } from "@/components/app/screens/ask";

export const generateMetadata = () => titleOf("ask", "demo-bank");

export default async function Page({ searchParams }: PageProps) {
  return <AskScreen demo="demo-bank" query={await searchParams} />;
}
