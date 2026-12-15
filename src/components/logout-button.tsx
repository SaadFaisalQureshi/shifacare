"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";

export function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function logout() {
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/login");
      router.refresh();
    }
  }
  return (
    <Button variant="outline" size="sm" onClick={logout} disabled={busy}>
      {busy ? <Loader2 className="animate-spin" /> : <LogOut />}
      <span className="hidden sm:inline">Logout</span>
    </Button>
  );
}
