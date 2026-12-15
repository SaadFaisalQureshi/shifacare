import { redirect } from "next/navigation";
import { homeFor } from "@/lib/home";
import { getSessionUser } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  redirect(homeFor(user.role));
}
