import { NextRequest, NextResponse } from "next/server";

// Server-only env var — no NEXT_PUBLIC_ prefix so it is never sent to the
// browser bundle.  Falls back to localhost for local dev.
const BACKEND_URL =
  process.env.BACKEND_URL ||
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  "http://127.0.0.1:8000";

// Must match EXCHANGE_SECRET in backend/.env.
// Set this in Vercel environment variables (not exposed to the browser —
// server-only env var, no NEXT_PUBLIC_ prefix).
const EXCHANGE_SECRET = process.env.EXCHANGE_SECRET ?? "";

/**
 * GET /api/auth/exchange?relay=<relay_token>&next=/dashboard/<username>
 *
 * Server-side relay token exchange.  This route is called by the backend
 * OAuth callback redirect (never the browser directly with a session token).
 *
 * Flow:
 *  1. Backend /auth/callback issues a 2-minute relay token and redirects here.
 *  2. This route forwards the relay token to the backend /auth/exchange.
 *  3. Backend validates the relay token (type + expiry), issues a full
 *     session token, and responds with Set-Cookie.
 *  4. This route copies that Set-Cookie header onto the response to the
 *     browser (now on the Vercel origin).
 *
 * IMPORTANT: We return a 200 HTML response (meta-refresh) rather than a 3xx
 * redirect.  Browsers silently drop Set-Cookie headers on redirect responses
 * (3xx), so a NextResponse.redirect() here would discard the session cookie
 * and leave the user perpetually unauthenticated.  A 200 response with an
 * immediate meta-refresh ensures the cookie is stored before navigation.
 *
 * The full 7-day session JWT is therefore never present in any URL, browser
 * history, or access log — only the short-lived relay token is, and it is
 * single-use by expiry (2 minutes).
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const relayToken = searchParams.get("relay");
  const next = searchParams.get("next") || "/";

  if (!relayToken) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  // Safety: only allow relative `next` paths to prevent open redirect.
  const redirectTarget = new URL(next, request.url);
  if (redirectTarget.origin !== new URL(request.url).origin) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  let backendResponse: Response;
  try {
    backendResponse = await fetch(
      `${BACKEND_URL}/auth/exchange?relay=${encodeURIComponent(relayToken)}`,
      {
        method: "GET",
        headers: {
          Accept: "application/json",
          // Pre-shared secret so /auth/exchange rejects calls that don't
          // originate from this Vercel deployment.  Defence-in-depth while
          // EC2 does not yet have TLS — the endpoint is not publicly
          // exploitable without this header.
          "X-Exchange-Secret": EXCHANGE_SECRET,
        },
      }
    );
  } catch {
    // Backend unreachable — send back to landing page rather than hanging.
    return NextResponse.redirect(new URL("/", request.url));
  }

  if (!backendResponse.ok) {
    // Relay token invalid or expired — start over.
    return NextResponse.redirect(new URL("/", request.url));
  }

  // Copy the session cookie from the backend response onto this 200 response.
  // We MUST use a 200 (not 3xx) here: browsers drop Set-Cookie on redirects.
  const setCookieHeader = backendResponse.headers.get("set-cookie");
  const safeNext = redirectTarget.pathname + redirectTarget.search;

  const html = `<!DOCTYPE html>
<html>
  <head>
    <meta http-equiv="refresh" content="0;url=${safeNext}" />
  </head>
  <body>Redirecting…</body>
</html>`;

  const response = new NextResponse(html, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
  if (setCookieHeader) {
    response.headers.set("set-cookie", setCookieHeader);
  }
  return response;
}
