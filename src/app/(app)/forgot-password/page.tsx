import type { Metadata } from "next";
import Link from "next/link";
import { ForgotForm } from "@/components/app/auth-forms";
import { AuthPage } from "@/components/app/auth-page";
import { getText } from "@/i18n/request";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getText()).auth.forgot.metaTitle };
}

export default async function Page() {
  const { auth } = await getText();
  return (
    <AuthPage
      title={auth.forgot.title}
      lead={auth.forgot.lead}
      footer={<Link href="/sign-in">{auth.check.back}</Link>}
    >
      <ForgotForm text={auth} />
    </AuthPage>
  );
}
