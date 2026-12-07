import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { seedDatabase } from "@/db/seed-runner";

export async function POST() {
  try {
    const db = getDb();
    const result = await seedDatabase(db);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error("[POST /api/seed]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to seed database" },
      { status: 500 }
    );
  }
}
