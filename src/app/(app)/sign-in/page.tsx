import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/app/auth-forms";
import { AuthPage } from "@/components/app/auth-page";
import { Notice } from "@/components/app/form";
import { getText } from "@/i18n/request";
import { getSession } from "@/lib/backend";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getText()).auth.signIn.metaTitle };
}

type Props = { searchParams: Promise<{ verified?: string; reset?: string; error?: string }> };

export default async function Page({ searchParams }: Props) {
  if (await getSession()) redirect("/app");
  const { auth } = await getText();
  // A confirmation link that expired comes back here with an error.
  const { verified, reset, error } = await searchParams;
  const done = reset ? auth.signIn.reset : verified ? auth.signIn.verified : undefined;
  return (
    <AuthPage
      title={auth.signIn.title}
      footer={
        <>
          {auth.signIn.noAccount} <Link href="/sign-up">{auth.signIn.signUp}</Link>
        </>
      }
    >
      <Notice tone={error ? "danger" : "success"} text={error ? auth.reset.invalidLink : done} />
      <SignInForm text={auth} />
    </AuthPage>
  );
}
