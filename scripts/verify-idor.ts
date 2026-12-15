import { proposeChange, getPatientAppointments, resetDemoData } from "../src/server/appointments";
import { db } from "../src/db"; import { users } from "../src/db/schema"; import { eq } from "drizzle-orm";
const uid = async (e: string) => (await db.select().from(users).where(eq(users.email, e)))[0].id;
(async () => {
  await resetDemoData();
  const bilalAppt = (await getPatientAppointments(await uid("bilal@shifacare.example")))[0];
  const r = await proposeChange(await uid("hira@shifacare.example"), { action: "CANCEL", appointmentId: bilalAppt.id });
  console.log("hira cancels bilal's appt ->", JSON.stringify(r).slice(0, 160));
  process.exit(0);
})();
