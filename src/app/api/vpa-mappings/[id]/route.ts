import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { vpaMappings } from "@/db/schema";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const res = db.delete(vpaMappings).where(eq(vpaMappings.id, id)).run();
    if (res.changes === 0) {
      return NextResponse.json({ error: "VPA mapping not found" }, { status: 404 });
    }
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Failed to delete VPA mapping" },
      { status: 500 }
    );
  }
}
