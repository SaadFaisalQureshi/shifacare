"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { ArrowUp, Check, HeartPulse, Loader2, RotateCcw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { describeToolCall } from "@/ai/progress";
import type { ProposalCard, SlotSuggestion } from "@/lib/contracts";
import { ConfirmationCard } from "./confirmation-card";
import { SuggestionChips } from "./suggestion-chips";
import { refreshAppointments } from "./events";

const EXAMPLES = [
  "Move my appointment to Friday, same time",
  "Book me with the dentist on Wednesday at 4",
  "Parson busy hoon, Friday kar do",
  "Cancel my appointment",
];

// Loose view of a tool part (type is `tool-<name>`).
interface ToolPartLike {
  type: string;
  state?: string;
  input?: unknown;
  output?: unknown;
  toolCallId?: string;
}
const isTool = (p: { type: string }): p is ToolPartLike => p.type.startsWith("tool-");

function RichText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <p className="whitespace-pre-wrap break-words leading-relaxed">
      {parts.map((s, i) =>
        s.startsWith("**") && s.endsWith("**") && s.length > 4 ? <strong key={i}>{s.slice(2, -2)}</strong> : <span key={i}>{s}</span>,
      )}
    </p>
  );
}

function Status({ children }: { children: React.ReactNode }) {
  return (
    <div className="animate-in fade-in flex items-center gap-2 text-sm text-muted-foreground duration-200" role="status">
      <Loader2 className="size-4 animate-spin text-primary" aria-hidden />
      <span className="animate-pulse">{children}</span>
    </div>
  );
}

const PAST: [RegExp, string][] = [
  [/^Checking /, "Checked "],
  [/^Looking up /, "Looked up "],
  [/^Preparing /, "Prepared "],
];
function pastTense(label: string): string {
  for (const [re, rep] of PAST) if (re.test(label)) return label.replace(re, rep).replace(/…$/, "");
  return "";
}

function DoneStep({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <Check className="size-3.5 text-green-600" aria-hidden />
      <span>{children}</span>
    </div>
  );
}

export function Chat({ firstName }: { firstName: string }) {
  const transport = useMemo(() => new DefaultChatTransport({ api: "/api/chat" }), []);
  const { messages, setMessages, sendMessage, regenerate, status, error, clearError } = useChat({ transport });
  const [input, setInput] = useState("");
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const prevStatus = useRef(status);
  const busy = status === "submitted" || status === "streaming";

  // Load persisted history once.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/chat", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then((h: UIMessage[]) => {
        if (!cancelled && Array.isArray(h) && h.length) setMessages((cur) => (cur.length ? cur : h));
      })
      .catch(() => {})
      .finally(() => !cancelled && setHistoryLoaded(true));
    return () => {
      cancelled = true;
    };
  }, [setMessages]);

  // Refresh appointments after each assistant message finishes.
  useEffect(() => {
    if (prevStatus.current !== "ready" && status === "ready") refreshAppointments();
    prevStatus.current = status;
  }, [status]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, status, error]);

  const send = useCallback(
    (text: string) => {
      const t = text.trim();
      if (!t || busy) return;
      clearError();
      sendMessage({ text: t });
      setInput("");
    },
    [busy, sendMessage, clearError],
  );

  // Only the latest ok proposal card with no later user message is actionable.
  const { latestProposalId, handledIds } = useMemo(() => {
    let id: string | null = null;
    const handled = new Set<string>();
    for (const m of messages) {
      if (m.role === "user") {
        if (id) handled.add(id);
        id = null;
        continue;
      }
      for (const p of m.parts as { type: string }[])
        if (isTool(p) && p.type === "tool-propose_change" && p.state === "output-available") {
          const o = p.output as { ok?: boolean; card?: ProposalCard } | undefined;
          if (o?.ok && o.card) id = o.card.proposalId;
        }
    }
    return { latestProposalId: id, handledIds: handled };
  }, [messages]);

  const addNote = useCallback(
    (text: string) => {
      setMessages((cur) => [...cur, { id: `note-${Date.now()}`, role: "assistant", parts: [{ type: "text", text }] } as UIMessage]);
    },
    [setMessages],
  );

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    send(input);
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(input);
    }
  };

  const last = messages[messages.length - 1];
  const lastHasVisible =
    last?.role === "assistant" && (last.parts as { type: string; text?: string }[]).some((p) => (p.type === "text" && p.text) || isTool(p));
  const showThinking = status === "submitted" || (status === "streaming" && !lastHasVisible);

  function renderPart(_m: UIMessage, part: { type: string; text?: string }, i: number) {
    if (part.type === "text") return part.text ? <RichText key={i} text={part.text} /> : null;
    if (!isTool(part)) return null;
    const p = part as unknown as ToolPartLike;
    const name = p.type.slice(5);
    if (p.state === "input-streaming" || p.state === "input-available") {
      let label = "Working on it…";
      try {
        label = describeToolCall(name, p.input) || label;
      } catch {}
      return <Status key={i}>{label}</Status>;
    }
    if (p.state === "output-error") return null;
    if (p.state === "output-available" && name !== "propose_change") {
      let label = "";
      try {
        label = describeToolCall(name, p.input);
      } catch {}
      const done = pastTense(label);
      if (done && name !== "get_available_slots")
        return (
          <DoneStep key={i}>{done}</DoneStep>
        );
      if (done)
        return (
          <div key={i}>
            <DoneStep>{done}</DoneStep>
            {renderSlots(p)}
          </div>
        );
    }
    if (p.state !== "output-available") return null;
    const out = p.output as
      | { ok?: boolean; card?: ProposalCard; message?: string; suggestions?: SlotSuggestion[] }
      | undefined;
    if (!out) return null;
    if (name === "propose_change") {
      if (out.ok && out.card)
        return (
          <ConfirmationCard
            key={p.toolCallId ?? i}
            card={out.card}
            superseded={out.card.proposalId !== latestProposalId}
            handled={handledIds.has(out.card.proposalId)}
            onResolved={addNote}
            onSuggest={send}
          />
        );
      return (
        <div key={i}>
          {out.message && <RichText text={out.message} />}
          <SuggestionChips suggestions={out.suggestions ?? []} onPick={send} disabled={busy} />
        </div>
      );
    }
    if (name === "get_available_slots" && out.suggestions?.length)
      return <SuggestionChips key={i} suggestions={out.suggestions} onPick={send} disabled={busy} />;
    return null;
  }

  function renderSlots(p: ToolPartLike) {
    const out = p.output as { suggestions?: SlotSuggestion[] } | undefined;
    return out?.suggestions?.length ? <SuggestionChips suggestions={out.suggestions} onPick={send} disabled={busy} /> : null;
  }

  return (
    <section aria-label="Chat with the clinic assistant" className="flex h-[calc(100dvh-14rem)] min-h-[28rem] flex-col overflow-hidden rounded-2xl border bg-card shadow-sm lg:h-[calc(100dvh-8.5rem)]">
      <div className="flex-1 space-y-4 overflow-y-auto px-3 py-4 sm:px-5" aria-live="polite">
        {messages.length === 0 && (
          <div className="animate-in fade-in slide-in-from-bottom-2 mx-auto flex max-w-xl flex-col items-center px-2 pt-6 text-center duration-500">
            <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <HeartPulse className="size-7" aria-hidden />
            </div>
            <h2 className="text-xl font-semibold tracking-tight">{historyLoaded ? `Hello ${firstName}, how can I help?` : "Loading your conversation…"}</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Book, move or cancel appointments in plain English or Roman Urdu. You always confirm before anything changes.
            </p>
            <div className="mt-6 grid w-full gap-2 sm:grid-cols-2">
              {EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => send(ex)}
                  className="min-h-12 rounded-xl border bg-background px-3.5 py-2.5 text-left text-sm transition hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]"
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="animate-in fade-in slide-in-from-bottom-1 flex justify-end duration-200">
              <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm text-primary-foreground">
                {(m.parts as { type: string; text?: string }[]).map((p, i) => (p.type === "text" ? <RichText key={i} text={p.text ?? ""} /> : null))}
              </div>
            </div>
          ) : (
            <div key={m.id} className="animate-in fade-in slide-in-from-bottom-1 flex gap-2.5 duration-200">
              <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary" aria-hidden>
                <HeartPulse className="size-4" />
              </div>
              <div className="min-w-0 max-w-[88%] space-y-2 text-sm">
                {(m.parts as { type: string; text?: string }[]).map((p, i) => renderPart(m, p, i))}
              </div>
            </div>
          ),
        )}

        {showThinking && (
          <div className="flex gap-2.5">
            <div className="size-8 shrink-0" />
            <Status>Understanding your request…</Status>
          </div>
        )}

        {error && (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            <TriangleAlert className="size-4 shrink-0" aria-hidden />
            <span className="flex-1">The assistant is temporarily unavailable — please try again or call reception.</span>
            <Button
              variant="outline"
              size="sm"
              className="h-10"
              onClick={() => {
                clearError();
                regenerate();
              }}
            >
              <RotateCcw aria-hidden /> Retry
            </Button>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={onSubmit} className="flex items-end gap-2 border-t bg-background/60 p-3">
        <label htmlFor="chat-input" className="sr-only">
          Message the clinic assistant
        </label>
        <textarea
          id="chat-input"
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKey}
          disabled={busy}
          placeholder="Type your request…"
          className="max-h-32 min-h-11 flex-1 resize-none rounded-xl border bg-background px-3.5 py-2.5 text-sm outline-none transition focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-60"
        />
        <Button type="submit" size="icon" className="size-11 rounded-xl active:scale-95" disabled={busy || !input.trim()} aria-label="Send message">
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : <ArrowUp aria-hidden />}
        </Button>
      </form>
    </section>
  );
}
