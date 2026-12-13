import { titleOf, type NodePageProps } from "@/components/app/page-meta";
import { NodeScreen } from "@/components/app/screens/node";

export const generateMetadata = () => titleOf("map", false);

export default async function Page({ params }: NodePageProps) {
  return <NodeScreen demo={false} id={(await params).id} />;
}
