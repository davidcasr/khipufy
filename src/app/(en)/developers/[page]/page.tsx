import { SitePage, sitePageMetadata } from "@/components/landing/site-page";
import { DEVELOPER_PAGES, type PageKey } from "@/lib/site-pages";

type Props = { params: Promise<{ page: string }> };

// Any other address is a 404, so `page` is always one of the keys.
export const dynamicParams = false;

export function generateStaticParams() {
  return DEVELOPER_PAGES.map((page) => ({ page }));
}

export async function generateMetadata({ params }: Props) {
  return sitePageMetadata("en", (await params).page as PageKey);
}

export default async function Page({ params }: Props) {
  return <SitePage locale="en" page={(await params).page as PageKey} />;
}
