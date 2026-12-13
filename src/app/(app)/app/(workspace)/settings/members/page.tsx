import { titleOf } from "@/components/app/page-meta";
import { MembersSettings } from "@/components/app/screens/settings";

export const generateMetadata = () => titleOf("settings", false);

export default function Page() {
  return <MembersSettings />;
}
