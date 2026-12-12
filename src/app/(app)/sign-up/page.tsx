import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SignUpForm } from "@/components/app/auth-forms";
import { AuthPage } from "@/components/app/auth-page";
import { getLocale, getText } from "@/i18n/request";
import { getSession } from "@/lib/backend";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getText()).auth.signUp.metaTitle };
}

export default async function Page() {
  if (await getSession()) redirect("/app");
  const { auth } = await getText();
  return (
    <AuthPage
      title={auth.signUp.title}
      lead={auth.signUp.lead}
      footer={
        <>
          {auth.signUp.haveAccount} <Link href="/sign-in">{auth.signUp.signIn}</Link>
        </>
      }
    >
      <SignUpForm text={auth} privacyUrl={(await getLocale()) === "es" ? "/es/privacy" : "/privacy"} />
    </AuthPage>
  );
}
