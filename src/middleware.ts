import { NextRequest, NextResponse } from "next/server";
import { COOKIE, signSession, verifySession } from "@/lib/session";
import { SESSION_IDLE_TIMEOUT_MS, SESSION_MAX_AGE_SECONDS } from "@/lib/session-timeout";

export async function middleware(req: NextRequest) {
  const session = await verifySession(req.cookies.get(COOKIE)?.value);
  if (!session) return NextResponse.redirect(new URL("/login", req.url));

  if (Date.now() - (session.lastActivityAt ?? 0) >= SESSION_IDLE_TIMEOUT_MS) {
    const response = NextResponse.redirect(new URL("/login?reason=idle", req.url));
    response.cookies.set(COOKIE, "", { path: "/", maxAge: 0 });
    return response;
  }

  const response = NextResponse.next();
  response.cookies.set(COOKIE, await signSession(session), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  return response;
}

export const config = { matcher: ["/((?!login|_next|favicon.ico|api/cron/office-subscriptions|api/site-seo/image).*)"] };
