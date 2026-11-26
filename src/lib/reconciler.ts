import { DeterministicDiscrepancy, SapExportRow, Severity } from "./schemas";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * RFC-4180 aware CSV parser (handles quoted commas cleanly without external dependencies).
 */
export function parseCsvText(csvText: string): SapExportRow[] {
  const lines = csvText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    throw new Error("CSV must include a header row and at least one SAP record.");
  }

  const parseLine = (line: string): string[] => {
    const out: string[] = [];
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
        out.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    out.push(current.trim());
    return out;
  };

  const headers = parseLine(lines[0]).map((h) => h.toLowerCase());
  const col = (name: string) => headers.indexOf(name);

  const requiredCols = [
    "plant_code",
    "article_number",
    "article_description",
    "sap_book_qty",
    "physical_count_qty",
    "unit_cost_usd",
  ];
  for (const req of requiredCols) {
    if (col(req) === -1) {
      throw new Error(`Missing required CSV column: "${req}"`);
    }
  }

  const rows: SapExportRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const vals = parseLine(lines[i]);
    const get = (k: string) => {
      const idx = col(k);
      return idx >= 0 && idx < vals.length ? vals[idx] : "";
    };

    const sapBookQty = Number(get("sap_book_qty"));
    const physicalCountQty = Number(get("physical_count_qty"));
    const unitCostUsd = Number(get("unit_cost_usd"));

    if (Number.isNaN(sapBookQty) || Number.isNaN(physicalCountQty) || Number.isNaN(unitCostUsd)) {
      throw new Error(`Invalid numeric value on CSV row ${i + 1}`);
    }

    rows.push({
      plantCode: get("plant_code"),
      articleNumber: get("article_number"),
      articleDescription: get("article_description"),
      materialDoc: get("material_doc"),
      movementType: get("movement_type"),
      sapBookQty,
      physicalCountQty,
      unitCostUsd,
      posIdocStatus: get("pos_idoc_status") || "53",
      idocNumber: get("idoc_number"),
      poOrDeliveryRef: get("po_or_delivery_ref"),
      notes: get("notes"),
    });
  }

  return rows;
}

/**
 * Deterministic SAP Reconciliation Layer.
 * Performs 100% exact variance math, threshold filtering, and rule-based anomaly signal extraction
 * BEFORE invoking any LLM so arithmetic hallucinations are structurally impossible.
 */
export function detectDiscrepancies(
  rows: SapExportRow[],
  options?: { minQtyVariance?: number; minFinancialUsd?: number }
): {
  discrepancies: DeterministicDiscrepancy[];
  cleanRows: SapExportRow[];
} {
  const minQty = options?.minQtyVariance ?? 2;
  const minUsd = options?.minFinancialUsd ?? 25;

  const discrepancies: DeterministicDiscrepancy[] = [];
  const cleanRows: SapExportRow[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const varianceQty = round2(row.physicalCountQty - row.sapBookQty);
    const absVarianceQty = round2(Math.abs(varianceQty));
    const signedImpactUsd = round2(varianceQty * row.unitCostUsd);
    const financialImpactUsd = round2(absVarianceQty * row.unitCostUsd);

    const hasIdocError = row.posIdocStatus === "51" || row.posIdocStatus === "56";
    const exceedsThreshold = absVarianceQty >= minQty && financialImpactUsd >= minUsd;

    if (!hasIdocError && !exceedsThreshold) {
      cleanRows.push(row);
      continue;
    }

    // Check exact pack/case UOM multiple (e.g., 6x, 10x, 12x, 24x)
    let isRatioMultiple = false;
    let ratioFactor: number | null = null;
    if (row.physicalCountQty > 0 && row.sapBookQty > row.physicalCountQty) {
      const ratio = row.sapBookQty / row.physicalCountQty;
      if (Number.isInteger(ratio) && [6, 10, 12, 24, 36, 48].includes(ratio)) {
        isRatioMultiple = true;
        ratioFactor = ratio;
      }
    }

    const signals: string[] = [];
    const lowerNotes = row.notes.toLowerCase();

    if (hasIdocError) {
      signals.push(`IDoc Status ${row.posIdocStatus} failure (${row.idocNumber || "unnumbered"})`);
    }
    if (row.movementType === "101" && (lowerNotes.includes("duplicate") || lowerNotes.includes("identical") || lowerNotes.includes("102"))) {
      signals.push("Potential duplicate MIGO 101 GR without 102 reversal");
    }
    if (["301", "303", "311", "641"].includes(row.movementType) || lowerNotes.includes("in-transit") || lowerNotes.includes("transfer")) {
      signals.push("Inter-site stock transfer / in-transit lag detected");
    }
    if (isRatioMultiple && ratioFactor) {
      signals.push(`Exact ${ratioFactor}x UOM/pack multiple between SAP book (${row.sapBookQty}) and physical count (${row.physicalCountQty})`);
    }
    if (lowerNotes.includes("ean") || lowerNotes.includes("mm43") || lowerNotes.includes("uom") || lowerNotes.includes("barcode")) {
      signals.push("Article Master EAN/UOM mismatch indicator (MM43)");
    }
    if (lowerNotes.includes("spoilage") || lowerNotes.includes("scrap") || lowerNotes.includes("551") || lowerNotes.includes("perishable") || lowerNotes.includes("damaged")) {
      signals.push("Unposted spoilage/scrapping goods issue indicator (MB1A 551)");
    }
    if (row.movementType === "601" || lowerNotes.includes("pgi") || lowerNotes.includes("vl02n") || lowerNotes.includes("va02") || lowerNotes.includes("credit")) {
      signals.push("Outbound delivery / Post Goods Issue (VL02N/VA02) pending");
    }
    if (row.movementType === "702" || row.movementType === "701") {
      signals.push(`Physical inventory adjustment movement (${row.movementType}) flagged in MI20`);
    }
    if (financialImpactUsd >= 1000) {
      signals.push(`High-value exposure: $${financialImpactUsd.toFixed(2)}`);
    }

    let computedSeverity: Severity = "P3_MEDIUM";
    if (hasIdocError || financialImpactUsd >= 1000 || absVarianceQty >= 100) {
      computedSeverity = "P1_CRITICAL";
    } else if (financialImpactUsd >= 400 || absVarianceQty >= 20) {
      computedSeverity = "P2_HIGH";
    }

    discrepancies.push({
      id: `DISC-${String(discrepancies.length + 1).padStart(3, "0")}`,
      row,
      varianceQty,
      absVarianceQty,
      financialImpactUsd,
      signedImpactUsd,
      isRatioMultiple,
      ratioFactor,
      deterministicSignals: signals,
      computedSeverity,
    });
  }

  return { discrepancies, cleanRows };
}
