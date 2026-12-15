import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  isStepCount,
  isToolUIPart,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import { formatSlotLong } from "@/lib/clinic";
import type { AppointmentView, SlotSuggestion } from "@/lib/contracts";
import {
  cancelProposal,
  confirmProposal,
  getPatientAppointments,
  getPendingProposal,
} from "@/server/appointments";
import { loadChat, saveChat } from "@/server/chat";
import type { SessionUser } from "@/lib/contracts";
import { getArchivedChatSummaries, getPatientHistory } from "@/server/ai-history";
import { buildPatientContext } from "./history-format";
import { detectLang } from "./language";
import { buildSystemPrompt } from "./prompts/system.v1";
import {
  EMERGENCY_REPLY,
  EMERGENCY_REPLY_UR,
  INJECTION_REPLY,
  INJECTION_REPLY_UR,
  NO_REPLY,
  NO_REPLY_UR,
  OFF_TOPIC_REPLY,
  OFF_TOPIC_REPLY_UR,
  TOO_LONG_REPLY,
  TOO_LONG_REPLY_UR,
  detectGreeting,
  evaluateGuards,
  greetingReply,
  isOffTopicOutput,
} from "./guards";
import { NOT_CONFIGURED_MESSAGE, UNAVAILABLE_MESSAGE, getModel } from "./model";
import { createTools } from "./tools";

const MAX_HISTORY_FOR_MODEL = 24;

function textOf(m: UIMessage | undefined): string {
  if (!m) return "";
  return m.parts
    .map((p) => (p.type === "text" ? p.text : ""))
    .join("")
    .trim();
}

function describeAppointments(list: AppointmentView[], ur = false): string {
  const booked = list.filter((a) => a.status === "BOOKED");
  if (booked.length === 0) return ur ? "Aap ki koi upcoming appointment nahi hai." : "You have no upcoming appointments.";
  return booked.map((a) => `- ${a.doctorName} (${a.speciality}): ${formatSlotLong(a.date, a.time)}`).join("\n");
}

function suggestionsText(s: SlotSuggestion[]): string {
  if (!s?.length) return "";
  return `\nAvailable instead: ${s.map((x) => x.label).join("; ")}.`;
}

/** Drop tool parts that never finished (interrupted streams) so history always converts to valid model messages. */
function sanitize(messages: UIMessage[]): UIMessage[] {
  return messages
    .map((m) => ({
      ...m,
      parts: m.parts.filter(
        (p) =>
          (!isToolUIPart(p) || p.state === "output-available" || p.state === "output-error") &&
          // never feed earlier off-topic assistant output (e.g. code) back to the model
          !(m.role === "assistant" && p.type === "text" && isOffTopicOutput(p.text)),
      ),
    }))
    .filter((m) => m.parts.length > 0);
}

/** Short PATIENT CONTEXT block; never throws (history is a nice-to-have). */
async function loadPatientContext(patientId: string): Promise<string> {
  const [hist, chats, mine] = await Promise.all([
    getPatientHistory(patientId, 10).catch(() => null),
    getArchivedChatSummaries(patientId, 3).catch(() => []),
    getPatientAppointments(patientId).catch(() => [] as AppointmentView[]),
  ]);
  if (!hist && chats.length === 0 && mine.length === 0) return "";
  return buildPatientContext({
    upcomingCount: mine.filter((a) => a.status === "BOOKED").length,
    events: hist?.events ?? [],
    chatGists: chats,
  });
}

export async function handleChat(req: Request, user: SessionUser): Promise<Response> {
  if (Number(req.headers.get("content-length") ?? 0) > 200_000) return Response.json({ error: "Request too large" }, { status: 413 });
  let body: { messages?: UIMessage[]; message?: UIMessage } = {};
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const incoming =
    body.message ?? [...(body.messages ?? [])].reverse().find((m) => m.role === "user");
  const userText = textOf(incoming);
  if (!incoming || !userText) return Response.json({ error: "Empty message" }, { status: 400 });

  const patientId = user.id;
  const history = await loadChat(patientId).catch(() => [] as UIMessage[]);
  const userMessage: UIMessage = {
    id: incoming.id || crypto.randomUUID(),
    role: "user",
    parts: [{ type: "text", text: userText.slice(0, 4000) }],
  };
  const messages: UIMessage[] = [...history.filter((m) => m.id !== userMessage.id), userMessage];

  const pending = await getPendingProposal(patientId).catch(() => null);
  const ur = detectLang(userText) === "ur";
  const firstName = user.name.split(" ")[0] || "";
  const guard = evaluateGuards(userText, { hasPendingProposal: !!pending });

  const stream = createUIMessageStream({
    originalMessages: messages,
    onError: () => UNAVAILABLE_MESSAGE,
    onEnd: async ({ messages: finalMessages }) => {
      try {
        await saveChat(patientId, finalMessages);
      } catch (e) {
        console.error("[chat] saveChat failed", (e as Error)?.message);
      }
    },
    execute: async ({ writer }) => {
      let n = 0;
      const say = (text: string) => {
        const id = `g${++n}`;
        writer.write({ type: "text-start", id });
        writer.write({ type: "text-delta", id, delta: text });
        writer.write({ type: "text-end", id });
      };
      writer.write({ type: "start" });

      // ---- deterministic guards: the model is never called ----
      if (guard) {
        try {
          if (guard === "emergency") say(ur ? EMERGENCY_REPLY_UR : EMERGENCY_REPLY);
          else if (guard === "too_long") say(ur ? TOO_LONG_REPLY_UR : TOO_LONG_REPLY);
          else if (guard === "greeting") say(greetingReply(detectGreeting(userText) ?? "hello", ur ? "ur" : "en", firstName));
          else if (guard === "off_topic") say(ur ? OFF_TOPIC_REPLY_UR : OFF_TOPIC_REPLY);
          else if (guard === "injection") {
            const mine = await getPatientAppointments(patientId).catch(() => []);
            say(`${ur ? INJECTION_REPLY_UR : INJECTION_REPLY}\n${describeAppointments(mine, ur)}`);
          } else if (guard === "yes" && pending) {
            const r = await confirmProposal(patientId, pending.proposalId);
            say(r.ok ? r.message : `${r.message}${suggestionsText(r.suggestions)}`);
          } else if (guard === "no" && pending) {
            await cancelProposal(patientId, pending.proposalId);
            say(ur ? NO_REPLY_UR : NO_REPLY);
          }
        } catch (e) {
          console.error("[chat] guard failed", (e as Error)?.message);
          say(UNAVAILABLE_MESSAGE);
        }
        writer.write({ type: "finish" });
        return;
      }

      // ---- model path ----
      const model = getModel();
      if (!model) {
        say(NOT_CONFIGURED_MESSAGE);
        writer.write({ type: "finish" });
        return;
      }

      const patientContext = await loadPatientContext(patientId);
      let finished = false;
      let replaced = false;
      // Output guard: each text block is held until it ends, then released only if it stays on topic.
      const held = new Map<string, { start: { type: "text-start"; id: string }; text: string }>();
      try {
        const recent = sanitize(messages).slice(-MAX_HISTORY_FOR_MODEL);
        const result = streamText({
          model,
          system: buildSystemPrompt(firstName || "there", patientContext),
          messages: await convertToModelMessages(recent),
          tools: createTools(patientId),
          stopWhen: isStepCount(5),
          temperature: 0.2,
          maxRetries: 1,
          timeout: { totalMs: 45_000 },
        });
        const reader = toUIMessageStream({ stream: result.stream, sendStart: false, onError: () => UNAVAILABLE_MESSAGE }).getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value.type === "error") {
            console.error("[chat] model stream error", value.errorText);
            say(UNAVAILABLE_MESSAGE);
            await reader.cancel().catch(() => {});
            break;
          }
          if (value.type === "finish") finished = true;
          if (value.type === "text-start") {
            held.set(value.id, { start: { type: "text-start", id: value.id }, text: "" });
            continue;
          }
          if (value.type === "text-delta" && held.has(value.id)) {
            held.get(value.id)!.text += value.delta;
            continue;
          }
          if (value.type === "text-end" && held.has(value.id)) {
            const block = held.get(value.id)!;
            held.delete(value.id);
            if (isOffTopicOutput(block.text)) {
              console.warn("[chat] output guard replaced an off-topic reply");
              if (!replaced) say(ur ? OFF_TOPIC_REPLY_UR : OFF_TOPIC_REPLY);
              replaced = true;
            } else if (block.text) {
              writer.write(block.start);
              writer.write({ type: "text-delta", id: value.id, delta: block.text });
              writer.write(value);
            }
            continue;
          }
          writer.write(value);
        }
      } catch (e) {
        console.error("[chat] model call failed", (e as Error)?.message);
        say(UNAVAILABLE_MESSAGE);
      }
      if (!finished) writer.write({ type: "finish" });
    },
  });

  return createUIMessageStreamResponse({ stream });
}

export async function handleHistory(user: SessionUser): Promise<Response> {
  const messages = await loadChat(user.id).catch(() => [] as UIMessage[]);
  return Response.json(messages);
}
