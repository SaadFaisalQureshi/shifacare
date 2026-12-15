import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/server/token";
import { homeFor } from "@/lib/home";
import type { Role } from "@/lib/contracts";

// Which roles may open each area. Anyone else is sent to their own home page.
const AREAS: { prefix: string; roles: Role[] }[] = [
  { prefix: "/patient", roles: ["PATIENT"] },
  { prefix: "/reception", roles: ["RECEPTION", "ADMIN", "DOCTOR"] },
  { prefix: "/doctor", roles: ["DOCTOR"] },
  { prefix: "/admin", roles: ["ADMIN"] },
];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value).catch(() => null);
  if (!session) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  const area = AREAS.find((a) => pathname.startsWith(a.prefix));
  if (area && !area.roles.includes(session.role)) {
    return NextResponse.redirect(new URL(homeFor(session.role), req.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/patient/:path*", "/reception/:path*", "/doctor/:path*", "/admin/:path*"] };
