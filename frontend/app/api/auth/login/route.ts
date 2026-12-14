import { NextResponse } from "next/server";

// Server-only env var — this route runs exclusively on the server, so we
// prefer BACKEND_URL (no NEXT_PUBLIC_ prefix) to avoid leaking the EC2
// address to the browser bundle.  NEXT_PUBLIC_BACKEND_URL is kept as a
// fallback for zero-config local dev.
const BACKEND_URL =
  process.env.BACKEND_URL ||
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  "http://127.0.0.1:8000";

export async function GET() {
  return NextResponse.redirect(`${BACKEND_URL}/auth/login`);
}
