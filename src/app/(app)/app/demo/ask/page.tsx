import { titleOf, type PageProps } from "@/components/app/page-meta";
import { AskScreen } from "@/components/app/screens/ask";

export const generateMetadata = () => titleOf("ask", "demo");

export default async function Page({ searchParams }: PageProps) {
  return <AskScreen demo="demo" query={await searchParams} />;
}
