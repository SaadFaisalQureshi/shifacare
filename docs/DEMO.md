# ShifaCare - Demo pack

Before recording: open reception in a second browser profile or window, click **Reset demo data**, confirm clinic date shows Tue 15 Dec 2026. Have three windows ready: Bilal, Reception, Hira.

## 1. Video script (target 2:50, max 3:00)

| Time | Screen | Say |
|---|---|---|
| 0:00-0:15 | Title slide, then login page | "Clinics lose time to phone calls for every booking change. ShifaCare lets patients do it by chat, in English or Roman Urdu, without letting an AI touch the schedule on its own." |
| 0:15-0:30 | Login as bilal@shifacare.example, Demo123! | "I'm Bilal. My appointment panel shows Dr. Nadia, Thursday 17 December, 11:00." |
| 0:30-1:10 | Type: "Move my appointment to Friday 11:00" | "Notice the live progress line, it shows which tool the assistant is calling. Now a confirmation card appears: nothing has changed yet. The AI only proposed." Click **Confirm**. "The confirm button calls a plain backend endpoint, not the AI. My appointments now shows Friday 18 December, 11:00." |
| 1:10-1:45 | Switch to reception window | "Reception sees the new time within five seconds. The old Thursday 11:00 slot is free again, and the change history records old time to new time and who did it." |
| 1:45-2:20 | Switch to hira@shifacare.example. Type: "Book Dr. Nadia on Friday at 11:00" | "Hira asks for the slot Bilal just took. She is told it is unavailable and gets the nearest free alternatives. Even if two people confirmed at the same instant, a partial unique index in Postgres makes double booking impossible." |
| 2:20-2:40 | Hira chat: "kal Dr. Kashif ka appointment chahiye" (then, if time: "chest pain ho raha hai") | "Roman Urdu works: kal resolves to Wednesday 16 December from a calendar the backend generates, not from the model's guess. And for an emergency message, a guard runs before the model and answers call 1122." |
| 2:40-3:00 | Architecture slide | "AI proposes, backend decides. Read-only tools, a pending proposal, a transactional confirm, and a database constraint as the last line of defence. 58 tests, live on Vercel. Thank you." |

Word count of the spoken lines is about 330, which fits at roughly 140 words per minute with the on-screen pauses for loading and clicks.

Tips: pre-type nothing; keep each message short. If a Roman Urdu reply is slow, cut the emergency line, not the Hira block.

## 2. 60-second live pitch

"Every clinic knows the problem: the phone rings all morning for bookings and changes, and a double booking means an angry patient. ShifaCare is a chat assistant where patients book, move or cancel appointments in English or Roman Urdu.

The important design choice is that the AI never writes to the database. It can look up doctors and slots, and it can propose a change, which is stored as pending. The patient sees a confirmation card, and the Confirm button calls a normal backend endpoint that re-validates everything inside a transaction. A partial unique index on doctor, date and time makes double booking impossible, even with concurrent requests. The patient id always comes from the session, never from the model.

Before the model even runs, deterministic guards catch emergencies, send them to 1122, and refuse prompt injection and requests for other patients' data. Relative dates like kal, parson and next Monday are resolved from a calendar the backend generates.

Reception gets a live dashboard with filters, change history and a reset button. It is built with Next.js 16, the Vercel AI SDK, Drizzle and Postgres, covered by 58 tests, and it is live now."

## 3. Judge Q&A cheat sheet

1. **How do you stop the AI from booking something wrong?**
   It can't commit anything. `propose_change` only inserts a PENDING proposal. The Confirm endpoint (`POST /api/proposals/:id/confirm`) is plain backend code that re-checks clinic rules, ownership and slot availability in a transaction.
2. **How is double booking prevented?**
   Three layers: check at proposal time, re-check in the confirm transaction, and a partial unique index `(doctor_id, date, time) WHERE status = 'BOOKED'`. A unique violation is mapped to `SLOT_TAKEN` and returns nearest free slots.
3. **What tools does the model have?**
   `list_doctors`, `get_available_slots`, `get_my_appointments` (read-only) and `propose_change`. None accept a patient id. Tool arguments are zod-validated (doctor enum, `YYYY-MM-DD`, `HH:MM`, uuid).
4. **How do you handle prompt injection and privacy?**
   A deterministic regex guard runs before the LLM and refuses "ignore your rules", system-prompt requests and other-patient data requests, replying with the user's own appointments only. Even if bypassed, the model has no tool that can read or write other patients' data.
5. **Where does the patient identity come from?**
   The signed session cookie (`jose`, HS256, algorithm pinned, httpOnly). Services take `patientId` from the session; role is reloaded from the DB.
6. **How do relative dates like "kal" or "next Monday" work?**
   `upcomingCalendar()` in `src/lib/clinic.ts` generates a 21-day table from `CLINIC_TODAY` with English and Roman Urdu labels and injects it into the system prompt. The model maps words to dates using that table, and the backend validates the result.
7. **Why a fixed clinic date?**
   So the demo is reproducible. `CLINIC_TODAY=2026-12-15` is the only source of "today"; the past-slot check uses it too. Change one env var to move the clinic clock.
8. **How does "yes" typed in chat work?**
   A guard recognises clear yes/no phrases (including "haan", "theek hai", "nahi") only when a proposal is pending and the message contains nothing else. "Yes but make it 12:00" goes to the model.
9. **Why Postgres/Drizzle and how is the schema shaped?**
   Relational constraints do the safety work. Tables: users, appointments, proposals, change_log, chat_messages. Drizzle gives typed queries and `db:push`; Supabase pooler runs with `prepare: false`.
10. **What are the limitations and what is next?**
    Single clinic, fixed doctors, no SMS/email, free-tier AI quotas, pattern-based guards. Next: notifications, per-doctor schedules in the DB, rate limiting, and a larger multilingual eval set.

Bonus: **Why do the tests matter?** 58 Vitest tests cover guards, clinic rules/calendar and service logic, so the rules in `clinic.ts` are checked without calling the LLM.

## 4. Fallback plan

- Keep a recorded screen capture of the full path (0:15-2:40) as the backup video; link it at VIDEO_LINK_TBD.
- If the AI provider is rate-limited: set `AI_PROVIDER=openrouter` with the fallback key, or show the recording, and demonstrate the non-AI path live (reception dashboard, change history, Reset).
- If the live app is down: run locally (`npm run dev`) against the same database, or re-seed with `npm run db:seed`.
- Always click **Reset demo data** before each take or live run so seeded appointments are in place.
