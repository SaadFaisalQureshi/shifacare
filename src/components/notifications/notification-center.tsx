"use client";

import { Bell, BellRing, CheckCheck, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { genericAnnouncement } from "@/lib/announce-text";
import type { NotificationView } from "@/lib/contracts";
import { announce, getSoundOn, getVoiceMode, hasUrduVoice, setSoundOn, setVoiceMode, unlockAudio, voiceSupported, type VoiceMode } from "@/lib/voice";

const POLL_MS = 12_000;
const MODES: { value: VoiceMode; label: string }[] = [
  { value: "both", label: "English + اردو" },
  { value: "en", label: "English" },
  { value: "ur", label: "اردو" },
  { value: "off", label: "Voice off" },
];

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/**
 * WhatsApp-style notifications: bell with unread badge, dropdown list, in-app toast, system
 * (OS/browser) notification when the tab is in the background, a chime, and a spoken
 * announcement in English and/or Urdu. Polls /api/notifications every 12 s.
 */
export function NotificationCenter() {
  const [items, setItems] = useState<NotificationView[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<VoiceMode>(() => getVoiceMode());
  const [sound, setSound] = useState(() => getSoundOn());
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">(() =>
    typeof Notification === "undefined" ? "unsupported" : Notification.permission,
  );
  const [urdu, setUrdu] = useState<boolean | null>(null);
  const [canSpeak] = useState(() => voiceSupported());
  const seen = useRef<Set<string> | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void hasUrduVoice().then(setUrdu);
  }, []);

  const alertFor = useCallback((n: NotificationView) => {
    announce(n.speech ?? genericAnnouncement(n.title), n.kind === "CANCELLED" || n.kind === "NO_SHOW" ? "error" : "message");
    toast(n.title, { description: n.body, icon: <BellRing className="size-4" />, duration: 6000 });
    if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.visibilityState !== "visible") {
      try {
        const sys = new Notification(`ShifaCare · ${n.title}`, { body: n.body, tag: n.id, icon: "/favicon.ico" });
        sys.onclick = () => {
          window.focus();
          sys.close();
        };
      } catch {
        /* some mobile browsers only allow notifications from a service worker */
      }
    }
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications?limit=20", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { items: NotificationView[]; unread: number };
      setItems(data.items);
      setUnread(data.unread);
      if (seen.current === null) {
        seen.current = new Set(data.items.map((i) => i.id)); // first load: no alerts for old items
        return;
      }
      const fresh = data.items.filter((i) => !i.read && !seen.current!.has(i.id));
      data.items.forEach((i) => seen.current!.add(i.id));
      if (fresh.length) {
        alertFor(fresh[0]);
        if (fresh.length > 1) toast(`${fresh.length} new notifications`);
        window.dispatchEvent(new Event("appointments:refresh"));
      }
    } catch {
      /* offline: try again next tick */
    }
  }, [alertFor]);

  useEffect(() => {
    const first = setTimeout(() => void load(), 0);
    const t = setInterval(() => void load(), POLL_MS);
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    window.addEventListener("notifications:refresh", onFocus);
    return () => {
      clearTimeout(first);
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("notifications:refresh", onFocus);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  async function markAll() {
    await fetch("/api/notifications/read", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    setItems((x) => x.map((i) => ({ ...i, read: true })));
    setUnread(0);
  }

  async function enableAlerts() {
    unlockAudio();
    if (typeof Notification !== "undefined" && Notification.permission === "default") setPerm(await Notification.requestPermission());
    announce({ en: "Alerts are on.", ur: "اطلاعات آن ہو گئی ہیں۔", roman: "Itlaa'at on ho gayi hain." }, "success");
  }

  function changeMode(m: VoiceMode) {
    setMode(m);
    setVoiceMode(m);
    unlockAudio();
    if (m !== "off") announce({ en: "Voice announcements are on.", ur: "آواز میں اطلاعات آن ہیں۔", roman: "Awaaz mein itlaa'at on hain." }, "success");
  }

  function toggleSound() {
    const next = !sound;
    setSound(next);
    setSoundOn(next);
  }

  return (
    <div ref={box} className="notif-root relative">
      <button
        type="button"
        onClick={() => {
          unlockAudio();
          setOpen((o) => !o);
        }}
        className="relative inline-flex size-11 items-center justify-center rounded-full border border-border bg-card text-foreground transition hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <Bell className="size-5" aria-hidden />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-[#1DA851] px-1 text-[11px] font-bold leading-5 text-white shadow">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="notif-panel absolute right-0 z-50 mt-2 w-[min(92vw,380px)] overflow-hidden rounded-2xl border border-border bg-card text-left text-card-foreground shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <p className="font-semibold">Notifications</p>
            <button type="button" onClick={markAll} disabled={!unread} className="notif-action inline-flex items-center gap-1 text-sm text-primary disabled:opacity-40">
              <CheckCheck className="size-4" aria-hidden /> Mark all read
            </button>
          </div>

          <ul className="notif-list max-h-80 overflow-y-auto">
            {items.length === 0 && <li className="px-4 py-8 text-center text-sm text-muted-foreground">No notifications yet</li>}
            {items.map((n) => (
              <li key={n.id} className={`flex gap-3 border-b border-border/60 px-4 py-3 last:border-0 ${n.read ? "" : "bg-primary/5"}`}>
                <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-[#1DA851]"}`} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{n.title}</p>
                  <p className="text-sm text-muted-foreground">{n.body}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{ago(n.createdAt)}</p>
                </div>
              </li>
            ))}
          </ul>

          <div className="space-y-2 border-t border-border bg-muted/40 px-4 py-3 text-sm">
            {canSpeak && (
              <label className="flex items-center justify-between gap-2">
                <span>Voice announcements</span>
                <select value={mode} onChange={(e) => changeMode(e.target.value as VoiceMode)} className="notif-select rounded-md border border-border bg-background px-2 py-1">
                  {MODES.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {urdu === false && (mode === "ur" || mode === "both") && (
              <p className="text-xs text-muted-foreground">No Urdu voice on this device, so Urdu is spoken as Roman Urdu.</p>
            )}
            <div className="flex items-center justify-between gap-2">
              <button type="button" onClick={toggleSound} className="notif-action inline-flex items-center gap-1.5">
                {sound ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}
                Sound {sound ? "on" : "off"}
              </button>
              {perm === "default" && (
                <button type="button" onClick={enableAlerts} className="notif-action rounded-full bg-primary px-3 py-1 text-primary-foreground">
                  Enable desktop alerts
                </button>
              )}
              {perm === "denied" && <span className="text-xs text-muted-foreground">Desktop alerts blocked in browser settings</span>}
              {(perm === "granted" || perm === "unsupported") && (
                <button type="button" onClick={enableAlerts} className="notif-action text-primary">
                  Test alert
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
