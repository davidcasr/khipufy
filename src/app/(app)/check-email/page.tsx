import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ResendForm } from "@/components/app/auth-forms";
import { AuthPage } from "@/components/app/auth-page";
import { getText } from "@/i18n/request";
import { PENDING_EMAIL } from "@/lib/cookies";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getText()).auth.check.metaTitle };
}

export default async function Page() {
  const email = (await cookies()).get(PENDING_EMAIL)?.value;
  if (!email) redirect("/sign-in");
  const { auth } = await getText();
  return (
    <AuthPage
      title={auth.check.title}
      lead={
        <>
          {auth.check.verify} <b>{email}</b>. {auth.check.verifyHint}
        </>
      }
      footer={<Link href="/sign-in">{auth.check.back}</Link>}
    >
      <ResendForm text={auth} />
    </AuthPage>
  );
}
