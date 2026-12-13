import { Shell } from "@/components/app/shell";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Shell demo={true}>{children}</Shell>;
}
