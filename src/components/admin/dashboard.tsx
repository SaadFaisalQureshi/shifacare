"use client";

import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmailLog } from "./emails";
import { Overview } from "./overview";
import { UsersPanel } from "./users";
import { useAdminData } from "./use-admin-data";

export function AdminDashboard({ currentUserId }: { currentUserId: string }) {
  const { stats, users, error, refreshing, refresh } = useAdminData();
  return (
    <div className="grid gap-10 py-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-[var(--clinic-ink)] sm:text-3xl">Admin</h1>
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted-foreground" role={error ? "status" : undefined}>
            {error ? "Connection problem, retrying…" : "Live"}
          </span>
          <Button variant="outline" className="h-11 px-3" onClick={() => void refresh()} aria-label="Refresh">
            <RefreshCw className={refreshing ? "animate-spin" : ""} />
            Refresh
          </Button>
        </div>
      </div>
      <Overview stats={stats} error={error} />
      <UsersPanel users={users} error={error} currentUserId={currentUserId} onChanged={() => void refresh()} />
      <EmailLog stats={stats} error={error} />
    </div>
  );
}
