"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { UserAdminView } from "@/lib/contracts";
import type { AdminStats } from "@/server/admin";

export type { AdminStats };

export function useAdminData(intervalMs = 10000) {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<UserAdminView[] | null>(null);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const seq = useRef(0);

  const refresh = useCallback(async () => {
    const my = ++seq.current;
    setRefreshing(true);
    try {
      const [s, u] = await Promise.all([
        fetch("/api/admin/stats", { cache: "no-store", credentials: "same-origin" }),
        fetch("/api/admin/users", { cache: "no-store", credentials: "same-origin" }),
      ]);
      if (!s.ok || !u.ok) throw new Error("bad response");
      const [sd, ud] = await Promise.all([s.json(), u.json()]);
      if (my !== seq.current) return;
      setStats(sd as AdminStats);
      setUsers(ud as UserAdminView[]);
      setError(false);
    } catch {
      if (my === seq.current) setError(true);
    } finally {
      if (my === seq.current) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, intervalMs);
    return () => clearInterval(t);
  }, [refresh, intervalMs]);

  return { stats, users, error, refreshing, refresh };
}
