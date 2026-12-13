import { titleOf } from "@/components/app/page-meta";
import { HomeScreen } from "@/components/app/screens/home";

export const generateMetadata = () => titleOf("home", false);

export default function Page() {
  return <HomeScreen demo={false} />;
}
