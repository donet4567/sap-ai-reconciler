import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";

export async function GET() {
  const csvPath = path.join(process.cwd(), "src", "data", "sample_hypermarket_export.csv");
  const csvText = await fs.readFile(csvPath, "utf-8");
  return new NextResponse(csvText, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="sample_hypermarket_export.csv"',
    },
  });
}
