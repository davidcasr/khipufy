import { titleOf, type NodePageProps } from "@/components/app/page-meta";
import { NodeScreen } from "@/components/app/screens/node";

export const generateMetadata = () => titleOf("map", true);

export default async function Page({ params }: NodePageProps) {
  return <NodeScreen demo={true} id={(await params).id} />;
}
