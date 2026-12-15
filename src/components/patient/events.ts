export const APPOINTMENTS_REFRESH = "appointments:refresh";
export function refreshAppointments() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(APPOINTMENTS_REFRESH));
}
