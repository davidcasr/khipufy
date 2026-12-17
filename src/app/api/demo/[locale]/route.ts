import { NextResponse, type NextRequest } from "next/server";
import { isLocale, localeKey } from "@/i18n";
import { PREFERENCE } from "@/lib/cookies";
import { demoUrl } from "@/lib/site";

/** Only a screen of the demo, such as "/map" or "/features?view=product": never another site. */
const SCREEN = /^\/[a-z-]*(\?[a-z=&-]*)?$/;

/**
 * Opens the live demo in the language of the page the visitor came from. The landing is static, so it
 * can't save the choice itself: this sets the same cookie as the language switch of the app.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/api/demo/[locale]">) {
  const { locale } = await params;
  const screen = request.nextUrl.searchParams.get("screen") ?? "";
  // A relative address: behind the hosting proxy, the origin the server sees may not be the public one.
  const response = new NextResponse(null, { status: 303, headers: { Location: `${demoUrl}${SCREEN.test(screen) ? screen : ""}` } });
  if (isLocale(locale)) response.cookies.set(localeKey, locale, PREFERENCE);
  return response;
}
