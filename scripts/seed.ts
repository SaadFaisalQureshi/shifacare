import { config } from "dotenv";
config({ path: ".env.local" });

async function main() {
  const { seedDemoData } = await import("../src/server/seed");
  const { closeDb } = await import("../src/db");
  await seedDemoData();
  console.log("Seeded demo data (9 users, 3 upcoming + 6 past appointments, 5 medical records).");
  await closeDb();
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
