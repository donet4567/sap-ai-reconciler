import { NextResponse } from "next/server";
import {
  InvoiceMatchInputRow,
  SAMPLE_INVOICE_CLEAN,
  SAMPLE_INVOICE_EXCEPTIONS,
  parseInvoiceMatchCsv,
  runThreeWayInvoiceMatch,
} from "@/lib/invoice-matcher";

export async function GET() {
  const header =
    "poNumber,grnNumber,invoiceNumber,vendorName,materialCode,description,currency,poQty,grnQty,invQty,poUnitPrice,invUnitPrice,taxRatePct";
  const rows = SAMPLE_INVOICE_EXCEPTIONS.map((r) =>
    [
      r.poNumber,
      r.grnNumber,
      r.invoiceNumber,
      `"${r.vendorName}"`,
      r.materialCode,
      `"${r.description}"`,
      r.currency,
      r.poQty,
      r.grnQty,
      r.invQty,
      r.poUnitPrice,
      r.invUnitPrice,
      r.taxRatePct,
    ].join(",")
  );
  const csv = [header, ...rows].join("\n");

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="sap-3way-invoice-match-sample.csv"',
    },
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      useSample?: "exceptions" | "clean";
      csvText?: string;
      rows?: InvoiceMatchInputRow[];
      priceTolerancePct?: number;
    };

    const tolerance =
      typeof body.priceTolerancePct === "number" && body.priceTolerancePct >= 0
        ? Math.min(25, body.priceTolerancePct)
        : 2;

    let rows: InvoiceMatchInputRow[];
    if (body.csvText && body.csvText.trim().length > 0) {
      rows = parseInvoiceMatchCsv(body.csvText);
    } else if (Array.isArray(body.rows) && body.rows.length > 0) {
      rows = body.rows;
    } else if (body.useSample === "clean") {
      rows = SAMPLE_INVOICE_CLEAN;
    } else {
      rows = SAMPLE_INVOICE_EXCEPTIONS;
    }

    const report = await runThreeWayInvoiceMatch(rows, tolerance);
    return NextResponse.json(report, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to run 3-way invoice match.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
