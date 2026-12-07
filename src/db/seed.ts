import { createDatabase } from "./index";
import { seedDatabase } from "./seed-runner";

async function main() {
  const { db, sqlite } = createDatabase();
  try {
    console.log("Seeding Expense Tracker SQLite database with Indian UPI data...");
    const result = await seedDatabase(db);
    console.log("Seed complete:", JSON.stringify(result, null, 2));
  } finally {
    sqlite.close();
  }
}

main().catch((err) => {
  console.error("Failed to seed database:", err);
  process.exit(1);
});
