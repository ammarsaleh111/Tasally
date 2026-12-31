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
    if (process.env.NODE_ENV === "production" && request.method === "GET" &&
        !request.headers.has("rsc") && request.headers.get("accept")?.includes("text/html")) {
      const nonce = btoa(crypto.randomUUID());
      const policy = [
        "default-src 'self'",
        `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob: https://lh3.googleusercontent.com",
        "font-src 'self' data:",
        "connect-src 'self' https://formspree.io https://api.dictionaryapi.dev https://accounts.google.com https://www.googleapis.com",
        "worker-src 'self'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join("; ");
      // Next extracts the nonce from the forwarded policy for its scripts.
      headers.set("Content-Security-Policy", policy);
      const response = NextResponse.next({ request: { headers } });
      response.headers.set("Content-Security-Policy-Report-Only", policy);
      return response;
    }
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

