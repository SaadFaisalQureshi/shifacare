import { proposeChange, confirmProposal, cancelProposal, getPatientAppointments, listChangeLog, resetDemoData } from "../src/server/appointments";
import { db } from "../src/db";
import { users } from "../src/db/schema";
import { eq } from "drizzle-orm";
async function uid(e: string) { const [u] = await db.select().from(users).where(eq(users.email, e)); return u.id; }
(async () => {
  await resetDemoData();
  const bilal = await uid("bilal@shifacare.example"), hira = await uid("hira@shifacare.example");
  const p = await proposeChange(bilal, { action: "RESCHEDULE", date: "2026-12-18", time: "11:00" });
  console.log("1 propose:", JSON.stringify(p));
  console.log("2 before confirm:", (await getPatientAppointments(bilal)).map(a => a.date + " " + a.time));
  if (p.ok) console.log("3 confirm:", JSON.stringify(await confirmProposal(bilal, p.card.proposalId)).slice(0, 160));
  console.log("4 after:", (await getPatientAppointments(bilal)).map(a => a.date + " " + a.time));
  const d = await proposeChange(hira, { action: "BOOK", doctorId: "nadia", date: "2026-12-18", time: "11:00" });
  console.log("5 hira double:", JSON.stringify(d));
  const sat = await proposeChange(hira, { action: "BOOK", doctorId: "nadia", date: "2026-12-19", time: "11:00" });
  console.log("6 saturday:", JSON.stringify(sat).slice(0, 260));
  const tue = await proposeChange(hira, { action: "BOOK", doctorId: "kashif", date: "2026-12-22", time: "16:00" });
  console.log("7 dentist tue:", JSON.stringify(tue).slice(0, 260));
  const ok = await proposeChange(hira, { action: "BOOK", doctorId: "nadia", date: "2026-12-18", time: "11:30" });
  if (ok.ok) { await cancelProposal(hira, ok.card.proposalId); console.log("8 cancelled proposal -> hira appts:", (await getPatientAppointments(hira)).length); }
  console.log("9 history:", (await listChangeLog(5)).map(c => `${c.action} ${c.oldDate ?? ""} ${c.oldTime ?? ""} -> ${c.newDate} ${c.newTime} by ${c.byName}`));
  await resetDemoData(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
