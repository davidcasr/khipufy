import { titleOf, type NodePageProps } from "@/components/app/page-meta";
import { NodeScreen } from "@/components/app/screens/node";

export const generateMetadata = () => titleOf("map", "demo-bank");

export default async function Page({ params }: NodePageProps) {
  return <NodeScreen demo="demo-bank" id={(await params).id} />;
}
