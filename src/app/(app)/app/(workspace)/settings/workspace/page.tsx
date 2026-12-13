import { titleOf } from "@/components/app/page-meta";
import { WorkspaceSettings } from "@/components/app/screens/settings";

export const generateMetadata = () => titleOf("settings", false);

export default function Page() {
  return <WorkspaceSettings />;
}
