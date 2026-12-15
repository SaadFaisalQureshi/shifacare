import { NextResponse } from "next/server";
import { handle } from "@/server/http";
import { SignupBody, signup } from "@/server/signup";

export const POST = handle(async (req: Request) => {
  const parsed = SignupBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Please check the form" }, { status: 400 });
  }
  const result = await signup(parsed.data);
  return NextResponse.json(result, { status: result.status === "SIGNED_IN" ? 201 : 202 });
});
