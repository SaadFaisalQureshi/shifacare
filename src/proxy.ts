import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/server/token";

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value).catch(() => null);
  if (!session) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  // Wrong-role users are sent to their own area.
  const staff = session.role === "RECEPTION" || session.role === "DOCTOR" || session.role === "ADMIN";
  if (pathname.startsWith("/reception") && !staff) return NextResponse.redirect(new URL("/patient", req.url));
  if (pathname.startsWith("/patient") && staff) return NextResponse.redirect(new URL("/reception", req.url));
  return NextResponse.next();
}

export const config = { matcher: ["/patient/:path*", "/reception/:path*"] };
