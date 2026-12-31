import { isArabicRoute } from "./lib/routeLocale";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const canonicalHost = (process.env.NEXT_PUBLIC_CANONICAL_HOST || process.env.CANONICAL_HOST || "").toLowerCase();
const canonicalProtocol = process.env.NEXT_PUBLIC_CANONICAL_PROTOCOL || "https";
// Opt in only after the custom domain and TLS have been verified.
const enforceCanonical = process.env.NODE_ENV === "production" && process.env.ENFORCE_CANONICAL_REDIRECT === "true" && Boolean(canonicalHost);

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (pathname.startsWith("/api/")) return NextResponse.next();

  const requestHost = (request.headers.get("host") || "").toLowerCase();
  if (!enforceCanonical || requestHost === canonicalHost || !["GET", "HEAD"].includes(request.method)) {
    const headers = new Headers(request.headers);
    headers.set("x-tasally-locale", isArabicRoute(pathname) ? "ar" : "en");
    return NextResponse.next({ request: { headers } });
  }

  const redirectUrl = request.nextUrl.clone();
  redirectUrl.protocol = `${canonicalProtocol}:`;
  redirectUrl.host = canonicalHost;
  return NextResponse.redirect(redirectUrl, 307);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};

