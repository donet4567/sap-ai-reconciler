import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

export const InvoiceMatchInputRowSchema = z.object({
  id: z.string().min(1).optional(),
  poNumber: z.string().min(1),
  grnNumber: z.string().default(""),
  invoiceNumber: z.string().min(1),
  vendorName: z.string().min(1),
  materialCode: z.string().min(1),
  description: z.string().min(1),
  currency: z.string().default("AED"),
  poQty: z.number().nonnegative(),
  grnQty: z.number().nonnegative(),
  invQty: z.number().nonnegative(),
  poUnitPrice: z.number().nonnegative(),
  invUnitPrice: z.number().nonnegative(),
  taxRatePct: z.number().min(0).max(50).default(5),
});

export type InvoiceMatchInputRow = z.infer<typeof InvoiceMatchInputRowSchema>;

export type InvoiceMatchStatus =
  | "APPROVED_3WAY_MATCH"
  | "BLOCKED_PRICE_VARIANCE"
  | "BLOCKED_QTY_VARIANCE"
  | "BLOCKED_MISSING_GRN"
  | "BLOCKED_DUPLICATE_INVOICE"
  | "BLOCKED_BOTH_VARIANCE";

export interface EvaluatedInvoiceLine {
  id: string;
  row: InvoiceMatchInputRow;
  poLineTotal: number;
  grnValue: number;
  invoiceSubtotal: number;
  invoiceTax: number;
  invoiceTotalWithTax: number;
  qtyVarianceVsGrn: number; // invQty - grnQty
  qtyVarianceVsPo: number; // invQty - poQty
  priceVarianceUnit: number; // invUnitPrice - poUnitPrice
  priceVariancePct: number;
  financialExposure: number; // overbilling / discrepancy value ex-tax
  isDuplicateInvoice: boolean;
  status: InvoiceMatchStatus;
  sapBlockCode: string; // NONE, PP, DQ, GRN_MISSING, DUP, PP+DQ
  recommendedTcodes: string[];
  reasonSummary: string;
  resolutionSteps: string[];
  vendorDisputeDraft: string;
  miroTicketDraft: string;
}

export interface InvoiceMatchReport {
  generatedAt: string;
  mode: "live-gemini" | "deterministic";
  priceTolerancePct: number;
  currency: string;
  summary: {
    totalLines: number;
    approvedLines: number;
    blockedLines: number;
    duplicateFlags: number;
    totalPoValue: number;
    totalInvoiceValue: number;
    totalExposure: number;
  };
  executiveNote: string;
  items: EvaluatedInvoiceLine[];
}

export const SAMPLE_INVOICE_EXCEPTIONS: InvoiceMatchInputRow[] = [
  {
    id: "INV-01",
    poNumber: "4500192841",
    grnNumber: "5000841120",
    invoiceNumber: "SUP-2026-8841",
    vendorName: "Al Marai Gulf Distribution LLC",
    materialCode: "10045821",
    description: "Fresh Laban 2L Family Pack (Case 6)",
    currency: "AED",
    poQty: 120,
    grnQty: 120,
    invQty: 120,
    poUnitPrice: 42.0,
    invUnitPrice: 46.5,
    taxRatePct: 5,
  },
  {
    id: "INV-02",
    poNumber: "4500192845",
    grnNumber: "5000841134",
    invoiceNumber: "GFD-90214",
    vendorName: "Gulf Foods Trading WLL",
    materialCode: "20031590",
    description: "Premium Basmati Rice 10kg Bag",
    currency: "AED",
    poQty: 200,
    grnQty: 165,
    invQty: 200,
    poUnitPrice: 54.0,
    invUnitPrice: 54.0,
    taxRatePct: 5,
  },
  {
    id: "INV-03",
    poNumber: "4500192850",
    grnNumber: "",
    invoiceNumber: "EMR-44109",
    vendorName: "Emirates Cold Chain Supplies",
    materialCode: "30088120",
    description: "Imported Olive Oil Extra Virgin 1L (Carton 12)",
    currency: "AED",
    poQty: 50,
    grnQty: 0,
    invQty: 50,
    poUnitPrice: 288.0,
    invUnitPrice: 288.0,
    taxRatePct: 5,
  },
  {
    id: "INV-04",
    poNumber: "4500192862",
    grnNumber: "5000841189",
    invoiceNumber: "DOHA-77312",
    vendorName: "Oasis Packaging & Retail Supplies",
    materialCode: "40012904",
    description: "Thermal POS Receipt Rolls 80mm (Box 50)",
    currency: "AED",
    poQty: 80,
    grnQty: 80,
    invQty: 80,
    poUnitPrice: 95.0,
    invUnitPrice: 95.8,
    taxRatePct: 5,
  },
  {
    id: "INV-05",
    poNumber: "4500192868",
    grnNumber: "5000841195",
    invoiceNumber: "GFD-90214",
    vendorName: "Gulf Foods Trading WLL",
    materialCode: "20031590",
    description: "Premium Basmati Rice 10kg Bag (Re-submitted Invoice)",
    currency: "AED",
    poQty: 200,
    grnQty: 165,
    invQty: 165,
    poUnitPrice: 54.0,
    invUnitPrice: 54.0,
    taxRatePct: 5,
  },
  {
    id: "INV-06",
    poNumber: "4500192875",
    grnNumber: "5000841211",
    invoiceNumber: "ALN-55019",
    vendorName: "Al Noor Dairy & Beverages",
    materialCode: "50091433",
    description: "Sparkling Mineral Water 330ml (Case 24)",
    currency: "AED",
    poQty: 150,
    grnQty: 130,
    invQty: 150,
    poUnitPrice: 26.0,
    invUnitPrice: 28.5,
    taxRatePct: 5,
  },
];

export const SAMPLE_INVOICE_CLEAN: InvoiceMatchInputRow[] = [
  {
    id: "CLN-01",
    poNumber: "4500193101",
    grnNumber: "5000842012",
    invoiceNumber: "QTR-2026-1011",
    vendorName: "Qatar Fresh Produce WLL",
    materialCode: "10099112",
    description: "Organic Dates Medjool 1kg Box",
    currency: "AED",
    poQty: 100,
    grnQty: 100,
    invQty: 100,
    poUnitPrice: 38.0,
    invUnitPrice: 38.0,
    taxRatePct: 5,
  },
  {
    id: "CLN-02",
    poNumber: "4500193105",
    grnNumber: "5000842019",
    invoiceNumber: "DXB-2026-3402",
    vendorName: "Dubai Retail Logistics LLC",
    materialCode: "40012904",
    description: "Barcode Shelf Labels 50x25mm (Pack 1000)",
    currency: "AED",
    poQty: 60,
    grnQty: 60,
    invQty: 60,
    poUnitPrice: 24.5,
    invUnitPrice: 24.7,
    taxRatePct: 5,
  },
];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseInvoiceMatchCsv(csvText: string): InvoiceMatchInputRow[] {
  const lines = csvText
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    throw new Error("CSV must include a header row and at least one invoice line.");
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ""));
  const idx = (names: string[]) => headers.findIndex((h) => names.includes(h));

  const poIdx = idx(["ponumber", "po", "purchaseorder"]);
  const grnIdx = idx(["grnnumber", "grn", "materialdoc", "goodsreceipt"]);
  const invIdx = idx(["invoicenumber", "invoice", "invno", "inv"]);
  const vendorIdx = idx(["vendorname", "vendor", "supplier"]);
  const matIdx = idx(["materialcode", "material", "sku", "article", "articlenumber"]);
  const descIdx = idx(["description", "item", "articledescription", "name"]);
  const curIdx = idx(["currency", "curr"]);
  const poQtyIdx = idx(["poqty", "orderedqty", "orderqty"]);
  const grnQtyIdx = idx(["grnqty", "receivedqty", "receiptqty"]);
  const invQtyIdx = idx(["invqty", "invoiceqty", "billedqty"]);
  const poPriceIdx = idx(["pounitprice", "poprice", "orderprice"]);
  const invPriceIdx = idx(["invunitprice", "invoiceprice", "billedprice"]);
  const taxIdx = idx(["taxratepct", "vat", "tax", "taxpct"]);

  if (poIdx === -1 || invIdx === -1 || poQtyIdx === -1 || invQtyIdx === -1) {
    throw new Error(
      "CSV headers must include poNumber, invoiceNumber, poQty, grnQty, invQty, poUnitPrice, invUnitPrice."
    );
  }

  return lines.slice(1).map((line, i) => {
    const cols = splitCsvLine(line);
    const num = (colIndex: number, fallback = 0) => {
      if (colIndex === -1) return fallback;
      const cleaned = (cols[colIndex] ?? "").replace(/[^0-9.-]/g, "");
      const parsed = Number(cleaned);
      return Number.isFinite(parsed) ? parsed : fallback;
    };

    return InvoiceMatchInputRowSchema.parse({
      id: `INV-${String(i + 1).padStart(2, "0")}`,
      poNumber: cols[poIdx] || `PO-${i + 1}`,
      grnNumber: grnIdx !== -1 ? cols[grnIdx] ?? "" : "",
      invoiceNumber: cols[invIdx] || `INV-${i + 1}`,
      vendorName: vendorIdx !== -1 && cols[vendorIdx] ? cols[vendorIdx] : "Supplier",
      materialCode: matIdx !== -1 && cols[matIdx] ? cols[matIdx] : `MAT-${i + 1}`,
      description: descIdx !== -1 && cols[descIdx] ? cols[descIdx] : "Line Item",
      currency: curIdx !== -1 && cols[curIdx] ? cols[curIdx].toUpperCase() : "AED",
      poQty: num(poQtyIdx),
      grnQty: num(grnQtyIdx),
      invQty: num(invQtyIdx),
      poUnitPrice: num(poPriceIdx),
      invUnitPrice: num(invPriceIdx),
      taxRatePct: num(taxIdx, 5),
    });
  });
}

/**
 * Pure deterministic 3-Way Invoice Match engine (ME23N PO vs MIGO GRN vs MIRO Invoice).
 * Zero arithmetic is delegated to the LLM.
 */
export function evaluateThreeWayMatch(
  rawRows: InvoiceMatchInputRow[],
  priceTolerancePct = 2
): Omit<InvoiceMatchReport, "mode" | "executiveNote"> {
  const seenVendorInvoices = new Set<string>();

  const items: EvaluatedInvoiceLine[] = rawRows.map((input, idx) => {
    const row = InvoiceMatchInputRowSchema.parse(input);
    const id = row.id || `INV-${String(idx + 1).padStart(2, "0")}`;

    const dupKey = `${row.vendorName.trim().toLowerCase()}::${row.invoiceNumber.trim().toLowerCase()}`;
    const isDuplicateInvoice = seenVendorInvoices.has(dupKey);
    seenVendorInvoices.add(dupKey);

    const poLineTotal = round2(row.poQty * row.poUnitPrice);
    const grnValue = round2(row.grnQty * row.poUnitPrice);
    const invoiceSubtotal = round2(row.invQty * row.invUnitPrice);
    const invoiceTax = round2(invoiceSubtotal * (row.taxRatePct / 100));
    const invoiceTotalWithTax = round2(invoiceSubtotal + invoiceTax);

    const qtyVarianceVsGrn = round2(row.invQty - row.grnQty);
    const qtyVarianceVsPo = round2(row.invQty - row.poQty);
    const priceVarianceUnit = round2(row.invUnitPrice - row.poUnitPrice);
    const priceVariancePct =
      row.poUnitPrice > 0 ? round2((priceVarianceUnit / row.poUnitPrice) * 100) : 0;

    const missingGrn = row.grnQty === 0 || !row.grnNumber.trim();
    const hasQtyBlock = !missingGrn && qtyVarianceVsGrn > 0;
    const hasPriceBlock = Math.abs(priceVariancePct) > priceTolerancePct;

    let status: InvoiceMatchStatus = "APPROVED_3WAY_MATCH";
    let sapBlockCode = "NONE";
    let financialExposure = 0;

    if (isDuplicateInvoice) {
      status = "BLOCKED_DUPLICATE_INVOICE";
      sapBlockCode = "DUP";
      financialExposure = invoiceSubtotal;
    } else if (missingGrn && row.invQty > 0) {
      status = "BLOCKED_MISSING_GRN";
      sapBlockCode = "GRN_MISSING";
      financialExposure = invoiceSubtotal;
    } else if (hasQtyBlock && hasPriceBlock) {
      status = "BLOCKED_BOTH_VARIANCE";
      sapBlockCode = "PP+DQ";
      financialExposure = round2(Math.max(0, invoiceSubtotal - grnValue));
    } else if (hasQtyBlock) {
      status = "BLOCKED_QTY_VARIANCE";
      sapBlockCode = "DQ";
      financialExposure = round2(Math.abs(qtyVarianceVsGrn) * row.invUnitPrice);
    } else if (hasPriceBlock) {
      status = "BLOCKED_PRICE_VARIANCE";
      sapBlockCode = "PP";
      financialExposure = round2(Math.abs(priceVarianceUnit) * row.invQty);
    }

    const curr = row.currency || "AED";
    let recommendedTcodes: string[] = ["ME23N", "MIRO"];
    let reasonSummary = "";
    let resolutionSteps: string[] = [];

    switch (status) {
      case "APPROVED_3WAY_MATCH":
        recommendedTcodes = ["ME23N", "MIGO", "MIRO"];
        reasonSummary = `Exact 3-way match verified: PO (${row.poQty}), GRN (${row.grnQty}), and Invoice (${row.invQty}) quantities align, and unit price variance (${priceVariancePct}%) is within the ±${priceTolerancePct}% tolerance.`;
        resolutionSteps = [
          `Confirm PO ${row.poNumber} and GRN ${row.grnNumber} references in MIRO.`,
          `Post supplier invoice ${row.invoiceNumber} (${curr} ${invoiceTotalWithTax.toFixed(2)} incl. ${row.taxRatePct}% VAT) for scheduled AP payment.`,
        ];
        break;

      case "BLOCKED_DUPLICATE_INVOICE":
        recommendedTcodes = ["MIR4", "FBL1N", "ME23N"];
        reasonSummary = `Duplicate vendor invoice detected: Invoice ${row.invoiceNumber} from ${row.vendorName} already exists in this audit batch (${curr} ${invoiceSubtotal.toFixed(2)} duplicate exposure).`;
        resolutionSteps = [
          `Verify existing posted/parked document for reference ${row.invoiceNumber} in FBL1N and MIR4.`,
          `Reject duplicate submission in MIRO and notify ${row.vendorName} AP team to prevent double payment.`,
          `Log duplicate-check alert in GLPI / AP audit trail.`,
        ];
        break;

      case "BLOCKED_MISSING_GRN":
        recommendedTcodes = ["MIGO", "ME23N", "MB51", "MRBR"];
        reasonSummary = `No Goods Receipt (GRN) posted against PO ${row.poNumber}, yet vendor billed ${row.invQty} units (${curr} ${invoiceSubtotal.toFixed(2)}). Invoice cannot clear 3-way match.`;
        resolutionSteps = [
          `Confirm physical delivery note & signed dock receipt with receiving warehouse for PO ${row.poNumber}.`,
          `If stock arrived, post Goods Receipt (MIGO Mvt 101) and verify in MB51 before releasing MIRO hold.`,
          `If undelivered, park invoice in MIRO and issue hold notice to ${row.vendorName}.`,
        ];
        break;

      case "BLOCKED_QTY_VARIANCE":
        recommendedTcodes = ["ME23N", "MIGO", "MB51", "MIRO", "MRBR"];
        reasonSummary = `Quantity Block (SAP DQ): Vendor billed ${row.invQty} units on ${row.invoiceNumber}, exceeding confirmed GRN ${row.grnNumber} (${row.grnQty} units) by +${qtyVarianceVsGrn} units (${curr} ${financialExposure.toFixed(2)} overbilling).`;
        resolutionSteps = [
          `Compare PO history in ME23N against Goods Receipt ${row.grnNumber} in MB51 to confirm ${row.grnQty} received units.`,
          `Check receiving dock for pending second delivery or unposted MIGO 101 slip for the missing ${qtyVarianceVsGrn} units.`,
          `Hold invoice under SAP block DQ in MIRO/MRBR and request a credit note for ${curr} ${financialExposure.toFixed(2)} if short-delivered.`,
        ];
        break;

      case "BLOCKED_PRICE_VARIANCE":
        recommendedTcodes = ["ME23N", "MIRO", "MRBR", "ME13"];
        reasonSummary = `Price Block (SAP PP): Invoiced unit price (${curr} ${row.invUnitPrice.toFixed(2)}) differs from PO ${row.poNumber} price (${curr} ${row.poUnitPrice.toFixed(2)}) by ${priceVariancePct > 0 ? "+" : ""}${priceVariancePct}% — exceeding ±${priceTolerancePct}% tolerance (${curr} ${financialExposure.toFixed(2)} impact).`;
        resolutionSteps = [
          `Validate contracted price and Purchasing Info Record (ME13) against PO ${row.poNumber} in ME23N.`,
          `Keep invoice blocked in MRBR under Price Variance (PP) pending Buyer / Commercial confirmation.`,
          `Request revised invoice or credit note from ${row.vendorName} for ${curr} ${financialExposure.toFixed(2)} if unapproved price increase.`,
        ];
        break;

      case "BLOCKED_BOTH_VARIANCE":
        recommendedTcodes = ["ME23N", "MIGO", "MIRO", "MRBR", "ME13"];
        reasonSummary = `Combined Price (PP) & Quantity (DQ) Block: Invoice bills +${qtyVarianceVsGrn} unreceived units AND charges ${priceVariancePct > 0 ? "+" : ""}${priceVariancePct}% above PO price (${curr} ${financialExposure.toFixed(2)} total excess vs GRN value).`;
        resolutionSteps = [
          `Place invoice ${row.invoiceNumber} on mandatory MIRO hold (PP + DQ) — do not release in MRBR.`,
          `Reconcile actual physical receipt (${row.grnQty} units on ${row.grnNumber}) in MIGO/MB51 and contracted unit price (${curr} ${row.poUnitPrice.toFixed(2)}) in ME23N.`,
          `Issue formal vendor discrepancy notice requesting a corrected invoice matching GRN qty (${row.grnQty}) and PO unit rate (${curr} ${row.poUnitPrice.toFixed(2)}).`,
        ];
        break;
    }

    const vendorDisputeDraft =
      status === "APPROVED_3WAY_MATCH"
        ? `Subject: Invoice ${row.invoiceNumber} Cleared for Payment — PO ${row.poNumber}\n\nHello ${row.vendorName} Accounts Team,\n\nYour invoice ${row.invoiceNumber} against PO ${row.poNumber} (GRN ${row.grnNumber}) for ${row.invQty} units of ${row.description} (${curr} ${invoiceTotalWithTax.toFixed(2)} incl. VAT) has passed 3-way verification and is queued for standard payment processing.\n\nRegards,\nERP & Accounts Payable Support`
        : `Subject: Payment Hold — 3-Way Match Discrepancy on Invoice ${row.invoiceNumber} (PO ${row.poNumber})\n\nHello ${row.vendorName} Accounts Team,\n\nInvoice ${row.invoiceNumber} referencing PO ${row.poNumber} (${row.description}) is currently on hold in SAP MIRO (${sapBlockCode}) due to the following verified variance:\n- PO Qty / Price: ${row.poQty} units @ ${curr} ${row.poUnitPrice.toFixed(2)}\n- Confirmed GRN Qty (${row.grnNumber || "Not Posted"}): ${row.grnQty} units\n- Invoiced Qty / Price: ${row.invQty} units @ ${curr} ${row.invUnitPrice.toFixed(2)}\n- Discrepancy Exposure: ${curr} ${financialExposure.toFixed(2)}\n\nPlease share a credit note / revised invoice or signed POD reference so we can clear the hold in SAP.\n\nRegards,\nERP & Accounts Payable Support`;

    const miroTicketDraft = [
      `TITLE: [${sapBlockCode}] 3-Way Invoice Hold — PO ${row.poNumber} / Inv ${row.invoiceNumber} (${curr} ${financialExposure.toFixed(2)})`,
      `VENDOR: ${row.vendorName}`,
      `MATERIAL: ${row.materialCode} — ${row.description}`,
      `SAP T-CODES: ${recommendedTcodes.join(", ")}`,
      `PO: ${row.poQty} x ${curr} ${row.poUnitPrice.toFixed(2)} = ${curr} ${poLineTotal.toFixed(2)}`,
      `GRN (${row.grnNumber || "MISSING"}): ${row.grnQty} units (Value: ${curr} ${grnValue.toFixed(2)})`,
      `INVOICE (${row.invoiceNumber}): ${row.invQty} x ${curr} ${row.invUnitPrice.toFixed(2)} = ${curr} ${invoiceSubtotal.toFixed(2)} (+${row.taxRatePct}% VAT = ${curr} ${invoiceTotalWithTax.toFixed(2)})`,
      `SUMMARY: ${reasonSummary}`,
    ].join("\n");

    return {
      id,
      row,
      poLineTotal,
      grnValue,
      invoiceSubtotal,
      invoiceTax,
      invoiceTotalWithTax,
      qtyVarianceVsGrn,
      qtyVarianceVsPo,
      priceVarianceUnit,
      priceVariancePct,
      financialExposure,
      isDuplicateInvoice,
      status,
      sapBlockCode,
      recommendedTcodes,
      reasonSummary,
      resolutionSteps,
      vendorDisputeDraft,
      miroTicketDraft,
    };
  });

  const approvedLines = items.filter((i) => i.status === "APPROVED_3WAY_MATCH").length;
  const blockedLines = items.length - approvedLines;
  const duplicateFlags = items.filter((i) => i.isDuplicateInvoice).length;
  const totalPoValue = round2(items.reduce((s, i) => s + i.poLineTotal, 0));
  const totalInvoiceValue = round2(items.reduce((s, i) => s + i.invoiceSubtotal, 0));
  const totalExposure = round2(items.reduce((s, i) => s + i.financialExposure, 0));
  const currency = items[0]?.row.currency ?? "AED";

  return {
    generatedAt: new Date().toISOString(),
    priceTolerancePct,
    currency,
    summary: {
      totalLines: items.length,
      approvedLines,
      blockedLines,
      duplicateFlags,
      totalPoValue,
      totalInvoiceValue,
      totalExposure,
    },
    items,
  };
}

export async function runThreeWayInvoiceMatch(
  rawRows: InvoiceMatchInputRow[],
  priceTolerancePct = 2
): Promise<InvoiceMatchReport> {
  const base = evaluateThreeWayMatch(rawRows, priceTolerancePct);
  let mode: "live-gemini" | "deterministic" = "deterministic";
  let executiveNote =
    base.summary.blockedLines === 0
      ? `All ${base.summary.totalLines} invoice lines cleared deterministic 3-way verification within ±${priceTolerancePct}% price tolerance and are ready for SAP MIRO posting.`
      : `${base.summary.blockedLines} of ${base.summary.totalLines} invoice lines failed 3-way match (preventing ${base.currency} ${base.summary.totalExposure.toLocaleString("en-US", { minimumFractionDigits: 2 })} in overbilling/unverified postings). Prioritize missing GRNs and duplicate invoice blocks in MRBR before payment run.`;

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (apiKey && base.items.length > 0) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const compactFacts = base.items
        .map(
          (i) =>
            `${i.id} | PO ${i.row.poNumber} | Inv ${i.row.invoiceNumber} | ${i.row.vendorName} | Status: ${i.status} (${i.sapBlockCode}) | Exposure: ${i.row.currency} ${i.financialExposure.toFixed(2)}`
        )
        .join("\n");

      const res = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: `You are a Senior SAP MM / Accounts Payable Analyst. Write a crisp 2-sentence executive audit summary for Finance & Procurement based STRICTLY on these verified deterministic 3-way match numbers (do not alter any figures):\n\nTotal Lines: ${base.summary.totalLines} | Approved: ${base.summary.approvedLines} | Blocked: ${base.summary.blockedLines} | Total Exposure: ${base.currency} ${base.summary.totalExposure.toFixed(2)}\n${compactFacts}`,
        config: { temperature: 0.1 },
      });
      const text = res.text?.trim();
      if (text && text.length > 20) {
        executiveNote = text;
        mode = "live-gemini";
      }
    } catch {
      // Safe deterministic fallback
    }
  }

  return {
    ...base,
    mode,
    executiveNote,
  };
}
