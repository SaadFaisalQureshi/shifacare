import { config } from "dotenv";
config({ path: ".env.local" });

async function main() {
  const { seedDemoData } = await import("../src/server/seed");
  const { closeDb } = await import("../src/db");
  await seedDemoData();
  console.log("Seeded demo data (8 users, 3 appointments).");
  await closeDb();
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
