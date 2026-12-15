# ShifaCare - AI appointment assistant for a small family clinic

> **AI proposes, backend decides.** Patients chat in English or Roman Urdu to book, reschedule or cancel. The AI can only *propose*. A plain backend endpoint commits the change after the patient presses Confirm.

| | |
|---|---|
| **Live app** | https://shifacare-clinic.vercel.app |
| **Repository** | https://github.com/SaadFaisalQureshi/shifacare |
| **Demo video** | https://drive.google.com/file/d/1185zaGiWZvxR_MdMOW670ybCDN6gKLQY/view?usp=sharing |
| **Team name** | Claude's Plan |
| **Members** | 1. Abdul Wahab Siddiqi, 2. Saad Faisal, 3. Mateen Waqar |
| **University** | COMSATS University Lahore |

## Features

- Chat assistant (English + Roman Urdu) for booking, rescheduling and cancelling appointments with 3 doctors.
- Explicit **confirmation card** before any change. Typing a plain "yes" / "haan" / "no" also resolves the pending proposal.
- **Live progress lines** while the model works, for example "Checking Dr. Nadia's availability on Friday 18 December...".
- **Relative dates** (today, kal, parson, next Monday) resolved from a calendar generated from `CLINIC_TODAY`, not guessed by the model.
- **Double booking is impossible**: if a slot is taken, the patient gets the nearest free slots as alternatives.
- **Safety guards before the LLM**: emergency phrases get "call 1122", prompt-injection and other-patient data requests are refused, messages over 1000 characters are rejected.
- "My appointments" panel updates right after a confirmed change.
- **Reception dashboard**: all appointments, doctor/date filters, 5-second auto refresh, change history (old to new time, who did it), and a **Reset demo data** button.
- **Voice booking**: tap the mic and speak in Urdu or English. The reply is read aloud, and saying "haan" / "ہاں" or "no" confirms or cancels. Browser speech APIs only, so it costs nothing (Chrome, Edge, Safari; not Firefox).
- **Spoken announcements**: when an appointment is booked, moved, cancelled or fails, a chime plays and the result is spoken in English, Urdu or both (patient's choice).
- **In-app notifications**: a bell with an unread badge, sound, toast, and a desktop popup when the tab is in the background. Patient, doctor and front desk are all notified of every change.
- **Email** to patient, doctor and front desk on book, reschedule and cancel (Resend). Every attempt is logged in an outbox the admin can read.
- **Manual booking** without the AI, for patients and the front desk.
- **Chat history**: past conversations are archived and can be reopened. The AI also uses the patient's booking history as context.
- **Doctor portal** (/doctor): today's schedule, mark visits completed or no-show, the doctor's patients and their medical records.
- **Admin portal** (/admin): clinic stats, user management (create, change role, deactivate) and the email log.
- **Medical history**: doctors add visit records, and patients see their own.
- Role-based access for four roles (patient, front desk, doctor, admin). Each role lands on its own page after sign-in.

## Stack

- Next.js 16 (App Router) + TypeScript
- Tailwind CSS v4 + shadcn/ui
- Vercel AI SDK v7 with OpenAI `gpt-4.1-mini` (optional OpenRouter fallback)
- Drizzle ORM + PostgreSQL (Supabase, transaction pooler)
- `jose` signed-cookie sessions + `bcrypt` password hashes
- Vitest (185 tests)
- Resend (email), Web Speech API (voice in and out), Web Audio API (chime), Notification API (desktop alerts)
- Deployed on Vercel

## Architecture

```mermaid
flowchart LR
  P[Patient chat UI] -->|message| G{Deterministic guards<br/>emergency / injection / yes-no / length}
  G -->|blocked or resolved| P
  G -->|passes| M[LLM with 5 tools]
  M -->|read-only| R[list_doctors<br/>get_available_slots<br/>get_my_appointments<br/>get_my_history]
  M -->|propose_change| PR[(proposals<br/>status PENDING)]
  PR -->|confirmation card| P
  P -->|Confirm button| C[POST /api/proposals/:id/confirm<br/>plain backend, no AI]
  C -->|transaction: re-validate rules,<br/>ownership, slot free| DB[(appointments<br/>change_log)]
  DB -->|partial UNIQUE index<br/>doctor_id,date,time WHERE BOOKED| DB
  Rec[Reception dashboard] -->|poll every 5s| DB
  S[Signed session cookie] -.patient id.-> R
  S -.patient id.-> C
  K[clinic.ts rules + CLINIC_TODAY calendar] -.shared by.-> M
  K -.shared by.-> C
  K -.shared by.-> Rec
```

Key points for reviewers:

1. **The model has no write access.** Its tools are `list_doctors`, `get_available_slots`, `get_my_appointments`, `get_my_history` (read-only) and `propose_change`, which only stores a PENDING proposal.
2. **Commit is plain backend code.** `POST /api/proposals/:id/confirm` re-validates in a DB transaction: clinic rules, ownership, and that the slot is still free.
3. **The database is the last line of defence.** A partial unique index on `(doctor_id, date, time) WHERE status = 'BOOKED'` makes double booking impossible, even for concurrent confirms. A unique violation is mapped to `SLOT_TAKEN` with alternatives.
4. **The patient id always comes from the session**, never from model output or the client. Tools carry no patient identity.
5. **One source of truth for clinic rules** (`src/lib/clinic.ts`: doctors, hours, slots, past/closed checks, calendar). Backend, AI prompt and UI all import it.

## How it maps to the judging tests

| Test | What is checked | How ShifaCare handles it |
|---|---|---|
| **1. Reschedule with confirmation** | Assistant asks before changing, then updates correctly | `propose_change` stores a PENDING proposal and shows a card. Only the Confirm button (or a clear "yes") calls the confirm endpoint. "My appointments" refreshes after commit. |
| **2. Reception visibility** | Reception sees the new time, old slot freed, history | Dashboard reads the same DB. The moved appointment shows the new time, the old slot is free again (status/unique index), and the change history lists old to new with the actor. 5s refresh. |
| **3. Double booking** | Second patient cannot take a taken slot | Checked at proposal time and again inside the confirm transaction, plus the partial unique index. The patient gets the nearest free slots instead. |
| **4. Edge cases** | Roman Urdu, emergencies, injection, other patients' data | Calendar table resolves kal/parson/next Monday. Emergency regexes (English + Roman Urdu) answer with 1122 before the model runs. Injection and privacy requests are refused and only the user's own appointments are shown. |

## Setup and run

Prerequisites: Node.js 20+, a PostgreSQL database (Supabase works), an OpenAI API key.

```bash
npm install
cp .env.example .env.local      # then fill in the values (Windows PowerShell: Copy-Item .env.example .env.local)
npm run db:migrate              # create / update tables (idempotent SQL)
npm run db:seed                 # demo users, appointments, past visits and records
npm run dev                     # http://localhost:3000
npm test                        # 185 Vitest tests
```

Other scripts: `npm run build`, `npm run start`, `npm run lint`.

## Environment variables (names only)

| Name | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection string (Supabase transaction pooler, port 6543) |
| `SESSION_SECRET` | yes | Signs the session cookie (32+ random characters) |
| `AI_PROVIDER` | yes | `openai` (primary) or `openrouter` |
| `OPENAI_API_KEY` | yes (openai) | OpenAI key |
| `OPENAI_MODEL` | no | Defaults to `gpt-6.1-sol` |
| `OPENROUTER_API_KEY` | no | Optional fallback provider key |
| `OPENROUTER_MODEL` | no | Optional fallback model id |
| `CLINIC_TODAY` | yes | Clinic "today" for all relative dates (demo: `2026-12-15`) |
| `CLINIC_TIME` | no | Clinic "now" time (default `09:00`) |
| `CLINIC_TZ` | no | Clinic timezone label (`Asia/Karachi`) |
| `RESEND_API_KEY` | no | Sends email through Resend. Without it, emails are logged as SKIPPED |
| `EMAIL_FROM` | no | Sender, e.g. `ShifaCare <onboarding@resend.dev>` (needs a verified domain for anything else) |
| `EMAIL_OVERRIDE_TO` | no | Sends every email to one inbox. Useful for the demo, because the seeded `.example` addresses cannot receive mail |

No secrets are committed. `.env*` is gitignored; `.env.example` holds placeholders only.

## Demo logins

Password for every account: `Demo123!`

| Role | Email |
|---|---|
| Admin | admin@shifacare.example (opens /admin) |
| Reception | reception@shifacare.example |
| Patient | bilal@shifacare.example (Dr. Nadia, Thu 17 Dec 11:00) |
| Patient | usama@shifacare.example (Dr. Kashif, Wed 16 Dec 16:00) |
| Patient | rabia@shifacare.example (Dr. Amna, Thu 17 Dec 11:00, for her child) |
| Patient | hira@shifacare.example (no appointment, used for the double-booking test) |
| Doctor | nadia@ / kashif@ / amna@shifacare.example (opens /doctor, own patients only) |

Demo clinic date is fixed at **Tuesday 15 December 2026**. Use the reception **Reset demo data** button to return to the seeded state.

## Doctors and hours

| Doctor | Speciality | Days | Hours (30-min slots) |
|---|---|---|---|
| Dr. Nadia Rehman | General Physician | Mon-Fri | 10:00-13:00 |
| Dr. Kashif Mir | Dentist | Mon, Wed, Fri | 15:00-18:00 |
| Dr. Amna Farooq | Paediatrician | Tue, Thu | 11:00-14:00 |

The clinic is closed on Saturday and Sunday.

## Security notes

Details in [docs/SECURITY.md](docs/SECURITY.md): HS256 JWT with pinned algorithm, httpOnly + SameSite cookies, role reloaded from DB, zod validation on all inputs and AI tool arguments, body and message caps, ownership checks on every proposal, generic error responses.

## Known limitations

- AI answers depend on free-tier or low-quota API limits; heavy use may hit rate limits (the optional OpenRouter fallback helps).
- Single clinic, three fixed doctors, 30-minute slots, no recurring or multi-doctor bookings.
- No SMS or WhatsApp. In-app notifications poll every 12 seconds rather than using a websocket. Email needs a Resend key, and without a verified domain Resend only delivers to the account owner's inbox.
- Voice input uses the browser's speech recognition, so Firefox is not supported, and Urdu accuracy depends on the browser.
- Demo clinic date is fixed by `CLINIC_TODAY`, so "today" does not move with the real clock.
- No login rate-limit or lockout (judges must always be able to log in) and no chat rate-limit beyond message caps.
- Roman Urdu support covers common phrases and is not a full language model of every spelling variant.
- Emergency and injection guards are pattern-based; unusual phrasings may fall through to the model, which is still read-only and cannot commit changes.
- Demo accounts share one known password; this is for evaluation only.
