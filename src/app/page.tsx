import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role === "PATIENT") redirect("/patient");
  redirect("/reception");
}
