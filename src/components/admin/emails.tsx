"use client";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { AdminStats } from "./use-admin-data";
import { SectionHeader, StatusMessage, cardCls, formatWhen } from "./shared";
import { Skeleton } from "@/components/ui/skeleton";

const TONE: Record<string, string> = {
  SENT: "bg-emerald-100 text-emerald-800",
  SKIPPED: "bg-amber-100 text-amber-800",
  FAILED: "bg-red-100 text-red-800",
};

function StatusBadge({ status }: { status: string }) {
  return <Badge className={cn("h-6 rounded-full px-2.5 font-semibold", TONE[status] ?? "bg-muted text-foreground")}>{status}</Badge>;
}

export function EmailLog({ stats, error }: { stats: AdminStats | null; error: boolean }) {
  const rows = stats?.recentEmails;
  return (
    <section id="emails" aria-labelledby="admin-emails-title" className="min-w-0">
      <SectionHeader id="admin-emails-title" title="Email outbox" hint="The 20 most recent notification emails." />
      <div className={cardCls}>
        {!rows ? (
          error ? (
            <StatusMessage tone="error">Could not load the email log.</StatusMessage>
          ) : (
            <div className="space-y-2" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-12 rounded-xl" />
              ))}
            </div>
          )
        ) : rows.length === 0 ? (
          <StatusMessage>No emails have been sent yet.</StatusMessage>
        ) : (
          <>
            <table className="hidden w-full text-left text-sm md:table">
              <thead className="text-xs tracking-wide text-muted-foreground uppercase">
                <tr>
                  <th className="pb-2 font-medium">To</th>
                  <th className="pb-2 font-medium">Subject</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2 font-medium">Error</th>
                  <th className="pb-2 text-right font-medium">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((e) => (
                  <tr key={e.id} className="align-top">
                    <td className="max-w-[14rem] py-3 pr-3 break-words">{e.to}</td>
                    <td className="py-3 pr-3 break-words">{e.subject}</td>
                    <td className="py-3 pr-3">
                      <StatusBadge status={e.status} />
                    </td>
                    <td className="max-w-[18rem] py-3 pr-3 text-xs break-words text-destructive">{e.error ?? ""}</td>
                    <td className="py-3 text-right whitespace-nowrap text-muted-foreground">{formatWhen(e.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="space-y-3 md:hidden">
              {rows.map((e) => (
                <li key={e.id} className="rounded-2xl border border-border bg-background p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge status={e.status} />
                    <time dateTime={e.createdAt} className="text-xs text-muted-foreground">
                      {formatWhen(e.createdAt)}
                    </time>
                  </div>
                  <p className="mt-2 font-medium break-words">{e.subject}</p>
                  <p className="text-muted-foreground break-all">{e.to}</p>
                  {e.error ? <p className="mt-1 text-xs break-words text-destructive">{e.error}</p> : null}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
