import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "@/i18n/routing";

// Next 16 renamed the "middleware" convention to "proxy". next-intl's
// middleware factory is the proxy handler.
const intlMiddleware = createMiddleware(routing);

const VALID_LOCALES = routing.locales as readonly string[];

export default function proxy(request: NextRequest) {
  const firstSegment = request.nextUrl.pathname.split("/")[1] ?? "";

  // localePrefix is "always": every real route is /<locale>/...
  // The bare root ("/") is left to next-intl (it redirects to the default locale).
  // Any other first segment that is not a known locale is genuinely not-found:
  // rewrite to the localized 404 so the FIRST response is 404 (and the URL +
  // styled not-found page are preserved), rather than redirect-then-404.
  if (firstSegment !== "" && !VALID_LOCALES.includes(firstSegment)) {
    return NextResponse.rewrite(
      new URL(`/${routing.defaultLocale}/_not-found`, request.url),
    );
  }

  return intlMiddleware(request);
}

export const config = {
  // Run on every path except API routes, Next internals, and files with an extension.
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
