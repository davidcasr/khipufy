import type { Metadata } from "next";
import Link from "next/link";
import { ResetForm } from "@/components/app/auth-forms";
import { AuthPage } from "@/components/app/auth-page";
import { Notice } from "@/components/app/form";
import { getText } from "@/i18n/request";

export async function generateMetadata(): Promise<Metadata> {
  // The address carries a one-time token: it must not travel to other sites.
  return { title: (await getText()).auth.reset.metaTitle, referrer: "no-referrer" };
}

type Props = { searchParams: Promise<{ token?: string; error?: string }> };

export default async function Page({ searchParams }: Props) {
  const { token, error } = await searchParams;
  const { auth } = await getText();
  return (
    <AuthPage title={auth.reset.title}>
      {token && !error ? (
        <ResetForm text={auth} token={token} />
      ) : (
        <>
          <Notice tone="danger" text={auth.reset.invalidLink} />
          <Link href="/forgot-password" className="btn">
            {auth.reset.newLink}
          </Link>
        </>
      )}
    </AuthPage>
  );
}
