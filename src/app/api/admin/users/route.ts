import { NextResponse } from "next/server";
import { CreateUserBody } from "@/server/admin-rules";
import { createUser, listUsers } from "@/server/admin";
import { handle } from "@/server/http";
import { requireRole } from "@/server/session";

export const GET = handle(async () => {
  await requireRole("ADMIN");
  return NextResponse.json(await listUsers());
});

export const POST = handle(async (req: Request) => {
  await requireRole("ADMIN");
  const body = CreateUserBody.parse(await req.json().catch(() => ({})));
  return NextResponse.json(await createUser(body), { status: 201 });
});
