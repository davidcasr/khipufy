import { titleOf, type PageProps } from "@/components/app/page-meta";
import { AskScreen } from "@/components/app/screens/ask";

export const generateMetadata = () => titleOf("ask", true);

export default async function Page({ searchParams }: PageProps) {
  return <AskScreen demo={true} query={await searchParams} />;
}
