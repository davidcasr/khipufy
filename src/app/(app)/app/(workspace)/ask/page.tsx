import { titleOf, type PageProps } from "@/components/app/page-meta";
import { AskScreen } from "@/components/app/screens/ask";

export const generateMetadata = () => titleOf("ask", false);

export default async function Page({ searchParams }: PageProps) {
  return <AskScreen demo={false} query={await searchParams} />;
}
