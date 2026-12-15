// SHARED CONTRACT between backend, AI and frontend. Change only via the orchestrator.
import type { DoctorId, SlotIssue } from "./clinic";

export type Role = "PATIENT" | "RECEPTION" | "DOCTOR" | "ADMIN";
export type AppointmentStatus = "BOOKED" | "CANCELLED" | "COMPLETED" | "NO_SHOW";
export type ChangeAction = "BOOKED" | "RESCHEDULED" | "CANCELLED" | "SEEDED" | "COMPLETED" | "NO_SHOW";

/** Patient profile. Health fields go only to the patient themself and to doctors. */
export interface PatientProfile {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  emergencyContact: string | null;
  bloodGroup?: string | null;
  allergies?: string | null;
  conditions?: string | null;
  medications?: string | null;
  createdAt: string;
}

export interface MedicalRecordView {
  id: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  authorName: string;
  appointmentId: string | null;
  visitDate: string;
  complaint: string | null;
  diagnosis: string | null;
  notes: string | null;
  prescription: string | null;
  followUp: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationView {
  id: string;
  kind: string;
  title: string;
  body: string;
  link: string | null;
  /** Spoken text for the voice announcer (null for older/generic notifications). */
  speech: { en: string; ur: string; roman: string } | null;
  read: boolean;
  createdAt: string;
}

export interface UserAdminView {
  id: string;
  email: string;
  name: string;
  role: Role;
  doctorId: string | null;
  active: boolean;
  /** Self-registered doctor waiting for admin approval. */
  pendingApproval: boolean;
  requestedSpeciality: string | null;
  phone: string | null;
  createdAt: string;
}

export interface ChatArchiveSummary {
  id: string;
  title: string;
  messageCount: number;
  createdAt: string;
}

/** Result of a direct (form / staff screen) booking action. */
export type DirectResult =
  | { ok: true; message: string; appointment: AppointmentView }
  | { ok: false; code: string; message: string; suggestions: SlotSuggestion[] };

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  doctorId?: DoctorId | null;
}

export interface AppointmentView {
  id: string;
  patientId: string;
  patientName: string; // only ever sent to the owner patient or reception
  doctorId: DoctorId;
  doctorName: string;
  speciality: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  status: AppointmentStatus;
  reason?: string | null;
  updatedAt: string; // ISO
}

export interface ChangeLogView {
  id: string;
  appointmentId: string;
  action: ChangeAction;
  oldDate?: string | null;
  oldTime?: string | null;
  newDate?: string | null;
  newTime?: string | null;
  byName: string; // "Bilal Hassan (patient)" / "Reception"
  patientName: string;
  doctorName: string;
  at: string; // ISO
}

export interface SlotSuggestion {
  doctorId: DoctorId;
  date: string;
  time: string;
  label: string; // "Fri 18 Dec, 11:30"
}

export type AvailabilityResult =
  | { ok: true; doctorId: DoctorId; date: string; free: string[]; booked: string[] }
  | { ok: false; issue: SlotIssue; message: string; suggestions: SlotSuggestion[] };

export type ProposalAction = "BOOK" | "RESCHEDULE" | "CANCEL";

export interface ProposalInput {
  action: ProposalAction;
  appointmentId?: string; // required for RESCHEDULE / CANCEL (must belong to the session patient)
  doctorId?: DoctorId; // required for BOOK; RESCHEDULE defaults to current doctor
  date?: string; // BOOK / RESCHEDULE
  time?: string; // BOOK / RESCHEDULE
  reason?: string;
}

/** Confirmation card payload. Rendered by the frontend from the propose_change tool output. */
export interface ProposalCard {
  proposalId: string;
  action: ProposalAction;
  doctorId: DoctorId;
  doctorName: string;
  old?: { date: string; time: string } | null; // RESCHEDULE / CANCEL
  new?: { date: string; time: string } | null; // BOOK / RESCHEDULE
  summary: string; // "Move your appointment from Thu 17 Dec 11:00 to Fri 18 Dec 11:00?"
}

export type ProposalResult =
  | { ok: true; card: ProposalCard }
  | {
      ok: false;
      code: SlotIssue | "SLOT_TAKEN" | "PATIENT_BUSY" | "NOT_FOUND" | "NOT_YOURS" | "NO_CHANGE" | "BAD_INPUT";
      message: string;
      suggestions: SlotSuggestion[];
    };

export type ConfirmResult =
  | { ok: true; message: string; appointment: AppointmentView }
  | { ok: false; code: "SLOT_TAKEN" | "PATIENT_BUSY" | "EXPIRED" | "NOT_FOUND" | "INVALID"; message: string; suggestions: SlotSuggestion[] };

/*
SERVER SERVICE FUNCTIONS (backend owns src/server/appointments.ts). AI tools and API routes call ONLY these.
Every function takes the patient id from the session; never from AI text.

  listDoctors(): Doctor[]                                         // re-export from @/lib/clinic
  getAvailability(doctorId, date): Promise<AvailabilityResult>   // rule check + booked slots
  nearestFreeSlots(doctorId, date, time?, limit = 3): Promise<SlotSuggestion[]>  // same day first, then following working days
  getPatientAppointments(patientId): Promise<AppointmentView[]>  // BOOKED first, upcoming
  proposeChange(patientId, input: ProposalInput): Promise<ProposalResult>  // full validation, stores PENDING proposal, supersedes older pending ones; NO appointment change
  getPendingProposal(patientId): Promise<ProposalCard | null>
  confirmProposal(patientId, proposalId): Promise<ConfirmResult>  // re-validate in a transaction, write change_log, map unique violation -> SLOT_TAKEN
  cancelProposal(patientId, proposalId): Promise<{ ok: true }>
  listAllAppointments(filter: { doctorId?: string; date?: string }): Promise<AppointmentView[]>  // reception only
  listChangeLog(limit = 50): Promise<ChangeLogView[]>               // reception only
  resetDemoData(): Promise<void>                                     // delete appointments, proposals, change_log, chat; re-seed

SESSION (backend owns src/server/session.ts):
  getSessionUser(): Promise<SessionUser | null>     // reads signed cookie "sc_session"
  requireRole(role): Promise<SessionUser>           // throws/401 otherwise

CHAT PERSISTENCE (backend owns table + src/server/chat.ts):
  loadChat(patientId): Promise<UIMessage[]>          // AI SDK UIMessage objects, stored as jsonb
  saveChat(patientId, messages: UIMessage[]): Promise<void>

API ROUTES
  POST /api/auth/login   {email,password} -> {user}    (backend)
  POST /api/auth/logout                                (backend)
  GET  /api/me           -> {user, clinicDate}          (backend)
  GET  /api/appointments/mine -> AppointmentView[]       (backend)
  POST /api/proposals/[id]/confirm -> ConfirmResult      (backend)  <- Confirm button calls this, NOT the AI
  POST /api/proposals/[id]/cancel  -> {ok}               (backend)
  GET  /api/reception/appointments?doctorId=&date= -> AppointmentView[]  (backend, RECEPTION)
  GET  /api/reception/history -> ChangeLogView[]          (backend, RECEPTION)
  POST /api/reception/reset -> {ok}                       (backend, RECEPTION)
  POST /api/chat  (AI SDK UI message stream)             (AI engineer)
  GET  /api/chat  -> UIMessage[] history                  (AI engineer)

AI TOOL NAMES (AI engineer owns src/ai/**; frontend renders by these names):
  list_doctors, get_available_slots{doctorId,date}, get_my_appointments, propose_change{ProposalInput}
  Tool outputs = the service result objects above. propose_change output = ProposalResult (card rendered with Confirm/Cancel).
  describeToolCall(toolName, input): string  exported from src/ai/progress.ts -> loading text,
  e.g. "Checking Dr. Nadia's availability on Friday 18 December…"
*/
