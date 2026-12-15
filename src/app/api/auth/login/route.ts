import { NextResponse } from "next/server";
import { z } from "zod";
import { handle } from "@/server/http";
import { login } from "@/server/session";

const Body = z.object({ email: z.string().email().max(200), password: z.string().min(1).max(200) });

export const POST = handle(async (req: Request) => {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Email and password are required" }, { status: 400 });
  const user = await login(parsed.data.email, parsed.data.password);
  if (!user) return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  return NextResponse.json({ user });
});
