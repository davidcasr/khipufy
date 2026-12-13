import { titleOf } from "@/components/app/page-meta";
import { ReposSettings } from "@/components/app/screens/settings";

export const generateMetadata = () => titleOf("settings", false);

export default function Page() {
  return <ReposSettings demo={false} />;
}
