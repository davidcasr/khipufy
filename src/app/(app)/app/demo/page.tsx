import { titleOf } from "@/components/app/page-meta";
import { HomeScreen } from "@/components/app/screens/home";

export const generateMetadata = () => titleOf("home", "demo");

export default function Page() {
  return <HomeScreen demo="demo" />;
}
