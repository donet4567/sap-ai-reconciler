import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

export const ErpDraftLineSchema = z.object({
  lineNo: z.number().int().positive(),
  sku: z.string(),
  description: z.string().min(1),
  quantity: z.number().positive(),
  uom: z.string().min(1),
  unitPrice: z.number().nonnegative(),
  lineTotal: z.number().nonnegative(),
  confidence: z.number().min(0).max(1),
  warnings: z.array(z.string()),
});

export type ErpDraftLine = z.infer<typeof ErpDraftLineSchema>;

export const ErpOrderDraftSchema = z.object({
  documentType: z.enum(["ME21N_PO", "VA01_SO"]),
  sapTcode: z.enum(["ME21N", "VA01"]),
  sourceChannel: z.enum(["WhatsApp", "Excel / CSV", "PDF / Email"]),
  partnerName: z.string().min(1),
  plantCode: z.string().min(1),
  requestedDeliveryDate: z.string().min(1),
  currency: z.string().min(3),
  paymentTerms: z.string().min(1),
  referenceNote: z.string(),
  extractionMode: z.enum(["live-gemini", "deterministic-parser"]),
  readinessStatus: z.enum(["READY_FOR_ERP", "NEEDS_REVIEW"]),
  totalLines: z.number().int().nonnegative(),
  totalUnits: z.number().nonnegative(),
  grandTotal: z.number().nonnegative(),
  validationAlerts: z.array(z.string()),
  lines: z.array(ErpDraftLineSchema),
});

export type ErpOrderDraft = z.infer<typeof ErpOrderDraftSchema>;

export const SAMPLE_ORDERS: Record<
  "whatsapp" | "csv" | "email",
  {
    label: string;
    sourceChannel: "WhatsApp" | "Excel / CSV" | "PDF / Email";
    targetDocType: "ME21N_PO" | "VA01_SO";
    rawText: string;
  }
> = {
  whatsapp: {
    label: "WhatsApp Store Replenishment",
    sourceChannel: "WhatsApp",
    targetDocType: "ME21N_PO",
    rawText: `From: Al Rayyan Hypermarket Receiving (Plant 1048)
Vendor: Al Marai Gulf Distribution LLC
Urgent restock needed before Friday promo - delivery by 2026-12-14, Currency AED, Net 30:
1) SKU 10045821 - Fresh Laban 2L Family Pack - 45 ctns @ 42.00
2) SKU 20031590 - Almond Milk Unsweetened 1L - 30 boxes @ 54.50
3) SKU 50091433 - Sparkling Water 330ml Case 24 - 80 cases @ 26.00
4) Greek Yogurt 500g Strawberry - 25 ctns @ 31.00 (check article code in MM43)
Ref: Store Promo Week 50`,
  },
  csv: {
    label: "Excel / CSV Bulk Order",
    sourceChannel: "Excel / CSV",
    targetDocType: "ME21N_PO",
    rawText: `Vendor,Plant,DeliveryDate,Currency,SKU,Description,Quantity,UOM,UnitPrice
Gulf Foods Trading WLL,1048,2026-12-15,QAR,20031590,Premium Basmati Rice 10kg Bag,120,BAG,52.00
Gulf Foods Trading WLL,1048,2026-12-15,QAR,30088120,Extra Virgin Olive Oil 1L Case 12,35,CS,285.00
Gulf Foods Trading WLL,1048,2026-12-15,QAR,40012904,Thermal POS Paper Rolls 80mm Box 50,40,BOX,92.50
Gulf Foods Trading WLL,1048,2026-12-15,QAR,50077210,Sunflower Cooking Oil 1.5L Carton 6,60,CS,64.00`,
  },
  email: {
    label: "PDF / Email Customer Order (VA01)",
    sourceChannel: "PDF / Email",
    targetDocType: "VA01_SO",
    rawText: `Subject: B2B Corporate Sales Order Request — Doha Hospitality Group
Customer: Doha Hospitality Group WLL
Delivery Plant: 1048
Requested Delivery: 2026-12-18
Currency: QAR | Payment Terms: Net 45
Please process the following items for hotel pantry replenishment:
- 200 pcs | SKU 60011204 | Arabica Whole Bean Coffee 1kg | QAR 68.00
- 150 boxes | SKU 60011298 | Premium English Breakfast Tea 100s | QAR 22.50
- 40 cases | SKU 60011340 | UHT Full Cream Milk 1L (12 Pack) | QAR 48.00
- 25 cartons | Sparkling Apple Juice 750ml | price TBC`,
  },
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function normalizeSapUom(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/[^a-z]/g, "");
  if (["cs", "case", "cases", "ctn", "ctns", "carton", "cartons"].includes(cleaned)) return "CS";
  if (["box", "boxes", "bx"].includes(cleaned)) return "BOX";
  if (["ea", "each", "pc", "pcs", "piece", "pieces", "unit", "units", "nos", "no"].includes(cleaned))
    return "EA";
  if (["pal", "pallet", "pallets", "plt", "plts"].includes(cleaned)) return "PAL";
  if (["kg", "kgs", "kilo", "kilos"].includes(cleaned)) return "KG";
  if (["bag", "bags"].includes(cleaned)) return "BAG";
  if (["pack", "packs", "pk", "pks"].includes(cleaned)) return "PK";
  return cleaned ? cleaned.toUpperCase().slice(0, 4) : "EA";
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQ = !inQ;
      }
    } else if (ch === "," && !inQ) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function finalizeDraft(
  partial: {
    documentType: "ME21N_PO" | "VA01_SO";
    sourceChannel: "WhatsApp" | "Excel / CSV" | "PDF / Email";
    partnerName: string;
    plantCode: string;
    requestedDeliveryDate: string;
    currency: string;
    paymentTerms: string;
    referenceNote: string;
    lines: Array<{
      sku: string;
      description: string;
      quantity: number;
      uom: string;
      unitPrice: number;
      confidence?: number;
    }>;
  },
  extractionMode: "live-gemini" | "deterministic-parser"
): ErpOrderDraft {
  const validationAlerts: string[] = [];

  const normalizedLines: ErpDraftLine[] = partial.lines.map((l, idx) => {
    const sku = (l.sku || "").trim();
    const uom = normalizeSapUom(l.uom || "EA");
    const qty = l.quantity > 0 ? round2(l.quantity) : 1;
    const unitPrice = l.unitPrice >= 0 ? round2(l.unitPrice) : 0;
    const lineTotal = round2(qty * unitPrice);
    const warnings: string[] = [];

    if (!sku || sku.toUpperCase() === "TBD" || sku.toUpperCase() === "MISSING") {
      warnings.push("Missing SAP Article/SKU — look up in MM43");
    }
    if (unitPrice === 0) {
      warnings.push("Unit price missing (0.00) — verify in ME13/VK13");
    }

    const confidence =
      l.confidence !== undefined
        ? Math.min(0.99, Math.max(0.5, round2(l.confidence)))
        : warnings.length === 0
        ? 0.96
        : 0.78;

    return {
      lineNo: (idx + 1) * 10,
      sku: sku || "TBD-LOOKUP",
      description: l.description.trim(),
      quantity: qty,
      uom,
      unitPrice,
      lineTotal,
      confidence,
      warnings,
    };
  });

  const missingSkuCount = normalizedLines.filter((l) => l.sku === "TBD-LOOKUP").length;
  const missingPriceCount = normalizedLines.filter((l) => l.unitPrice === 0).length;

  if (missingSkuCount > 0) {
    validationAlerts.push(
      `${missingSkuCount} line item(s) missing SAP material code — review before posting.`
    );
  }
  if (missingPriceCount > 0) {
    validationAlerts.push(
      `${missingPriceCount} line item(s) missing unit price — confirm pricing condition before posting.`
    );
  }
  if (normalizedLines.length === 0) {
    validationAlerts.push("No structured line items were detected in the input text.");
  }

  const totalUnits = round2(normalizedLines.reduce((s, l) => s + l.quantity, 0));
  const grandTotal = round2(normalizedLines.reduce((s, l) => s + l.lineTotal, 0));

  return ErpOrderDraftSchema.parse({
    documentType: partial.documentType,
    sapTcode: partial.documentType === "VA01_SO" ? "VA01" : "ME21N",
    sourceChannel: partial.sourceChannel,
    partnerName: partial.partnerName || "Unspecified Partner",
    plantCode: partial.plantCode || "1048",
    requestedDeliveryDate:
      partial.requestedDeliveryDate ||
      new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10),
    currency: (partial.currency || "AED").toUpperCase(),
    paymentTerms: partial.paymentTerms || "Net 30",
    referenceNote: partial.referenceNote || `${partial.sourceChannel} intake`,
    extractionMode,
    readinessStatus:
      validationAlerts.length === 0 && normalizedLines.length > 0
        ? "READY_FOR_ERP"
        : "NEEDS_REVIEW",
    totalLines: normalizedLines.length,
    totalUnits,
    grandTotal,
    validationAlerts,
    lines: normalizedLines,
  });
}

/**
 * Pure deterministic parser for CSV/Excel rows and structured/semi-structured WhatsApp & email order messages.
 */
export function parseOrderTextDeterministically(
  rawText: string,
  sourceChannel: "WhatsApp" | "Excel / CSV" | "PDF / Email",
  targetDocType: "ME21N_PO" | "VA01_SO"
): ErpOrderDraft {
  const cleaned = rawText.replace(/^\uFEFF/, "").trim();
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // Detect CSV / tabular format
  if (lines.length >= 2 && lines[0].includes(",")) {
    const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ""));
    const findIdx = (keys: string[]) => headers.findIndex((h) => keys.includes(h));
    const descIdx = findIdx(["description", "item", "product", "materialdescription", "name"]);
    const qtyIdx = findIdx(["quantity", "qty", "orderqty"]);

    if (descIdx !== -1 && qtyIdx !== -1) {
      const skuIdx = findIdx(["sku", "material", "materialcode", "article", "code"]);
      const uomIdx = findIdx(["uom", "unit", "pack"]);
      const priceIdx = findIdx(["unitprice", "price", "rate", "cost"]);
      const vendorIdx = findIdx(["vendor", "supplier", "customer", "partner", "vendorname"]);
      const plantIdx = findIdx(["plant", "plantcode", "site", "store"]);
      const dateIdx = findIdx(["deliverydate", "date", "reqdate"]);
      const currIdx = findIdx(["currency", "curr"]);

      const firstData = splitCsvLine(lines[1]);
      const parsedLines = lines.slice(1).map((l) => {
        const cols = splitCsvLine(l);
        const qty = Number((cols[qtyIdx] ?? "1").replace(/[^0-9.]/g, "")) || 1;
        const unitPrice =
          priceIdx !== -1 ? Number((cols[priceIdx] ?? "0").replace(/[^0-9.]/g, "")) || 0 : 0;
        return {
          sku: skuIdx !== -1 ? cols[skuIdx] ?? "" : "",
          description: cols[descIdx] || "Order Line Item",
          quantity: qty,
          uom: uomIdx !== -1 && cols[uomIdx] ? cols[uomIdx] : "EA",
          unitPrice,
        };
      });

      return finalizeDraft(
        {
          documentType: targetDocType,
          sourceChannel: "Excel / CSV",
          partnerName: vendorIdx !== -1 && firstData[vendorIdx] ? firstData[vendorIdx] : "Uploaded Sheet Partner",
          plantCode: plantIdx !== -1 && firstData[plantIdx] ? firstData[plantIdx] : "1048",
          requestedDeliveryDate: dateIdx !== -1 && firstData[dateIdx] ? firstData[dateIdx] : "",
          currency: currIdx !== -1 && firstData[currIdx] ? firstData[currIdx] : "AED",
          paymentTerms: "Net 30",
          referenceNote: "Imported from tabular spreadsheet",
          lines: parsedLines,
        },
        "deterministic-parser"
      );
    }
  }

  // Extract header metadata from freeform WhatsApp / Email / PDF text
  const partnerMatch = cleaned.match(/(?:vendor|supplier|customer|client|buyer)\s*[:\-]\s*([^\n|]+)/i);
  const plantMatch = cleaned.match(/(?:plant|site|store)\s*(?:code)?\s*[:\-#]?\s*([A-Z0-9\-]{3,10})/i);
  const dateMatch = cleaned.match(/(\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})/);
  const currMatch = cleaned.match(/\b(AED|QAR|SAR|USD|EUR|INR)\b/i);
  const termsMatch = cleaned.match(/\b(Net\s*\d+|COD|Prepaid|LC\s*\d+)\b/i);
  const refMatch = cleaned.match(/(?:ref|reference|subject)\s*[:\-]\s*([^\n]+)/i);

  const extractedItems: Array<{
    sku: string;
    description: string;
    quantity: number;
    uom: string;
    unitPrice: number;
  }> = [];

  for (const line of lines) {
    // Skip pure header lines
    if (/^(from|vendor|supplier|customer|subject|delivery|requested|currency|ref|urgent|please)\b/i.test(line)) {
      if (!/^\d+[\).\s]|^[-•*]/.test(line)) continue;
    }

    const stripped = line.replace(/^\s*(?:\d+[\)\.]|[-•*])\s*/, "").trim();
    if (!stripped) continue;

    // Pattern A: pipe-delimited "200 pcs | SKU 60011204 | Coffee 1kg | QAR 68.00"
    if (stripped.includes("|")) {
      const parts = stripped.split("|").map((p) => p.trim());
      let qty = 0;
      let uom = "EA";
      let sku = "";
      let unitPrice = 0;
      const descParts: string[] = [];

      for (const p of parts) {
        const qm = p.match(/^(\d+(?:\.\d+)?)\s*([a-zA-Z]+)?$/);
        const sm = p.match(/^(?:sku|art|mat|code)[\s:#-]*([A-Z0-9-]{4,})$/i);
        const pm = p.match(/(?:AED|QAR|SAR|USD|EUR|INR|\$|@)\s*(\d+(?:\.\d+)?)/i);
        if (qm && qty === 0) {
          qty = Number(qm[1]);
          if (qm[2]) uom = qm[2];
        } else if (sm && !sku) {
          sku = sm[1];
        } else if (pm) {
          unitPrice = Number(pm[1]);
        } else if (/price\s*tbc|tbd/i.test(p)) {
          unitPrice = 0;
        } else {
          descParts.push(p);
        }
      }

      if (qty > 0 && descParts.length > 0) {
        extractedItems.push({
          sku,
          description: descParts.join(" — "),
          quantity: qty,
          uom,
          unitPrice,
        });
        continue;
      }
    }

    // Pattern B: WhatsApp natural order "SKU 10045821 - Fresh Laban 2L - 45 ctns @ 42.00"
    const qtyUomMatch = stripped.match(
      /(\d+(?:\.\d+)?)\s*(ctns?|cartons?|boxes?|box|cases?|cs|pcs?|pieces?|units?|nos?|pallets?|plts?|bags?|kgs?|packs?|ea)\b/i
    );
    if (!qtyUomMatch) continue;

    const strippedNoNotes = stripped.replace(/\([^)]*\)/g, " ");
    const quantity = Number(qtyUomMatch[1]);
    const uom = qtyUomMatch[2];
    const skuMatch = strippedNoNotes.match(
      /\b(?:sku|art|article|mat|code)[\s:#-]*((?=[A-Z0-9-]*\d)[A-Z0-9-]{4,14})\b/i
    );
    const priceMatch = strippedNoNotes.match(/(?:@|AED|QAR|SAR|USD|EUR|INR|\$)\s*(\d+(?:\.\d+)?)/i);

    let desc = strippedNoNotes
      .replace(/\b(?:sku|art|article|mat|code)[\s:#-]*(?=[A-Z0-9-]*\d)[A-Z0-9-]{4,14}\b/gi, "")
      .replace(qtyUomMatch[0], "")
      .replace(/(?:@|AED|QAR|SAR|USD|EUR|INR|\$)\s*\d+(?:\.\d+)?/gi, "")
      .replace(/[-–—:|]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    if (!desc) desc = "Order Item";

    extractedItems.push({
      sku: skuMatch?.[1] ?? "",
      description: desc,
      quantity,
      uom,
      unitPrice: priceMatch ? Number(priceMatch[1]) : 0,
    });
  }

  return finalizeDraft(
    {
      documentType: targetDocType,
      sourceChannel,
      partnerName: partnerMatch?.[1]?.trim() || "Walk-in / Unspecified Partner",
      plantCode: plantMatch?.[1]?.trim() || "1048",
      requestedDeliveryDate: dateMatch?.[1] ?? "",
      currency: currMatch?.[1]?.toUpperCase() || "AED",
      paymentTerms: termsMatch?.[1] || "Net 30",
      referenceNote: refMatch?.[1]?.trim() || `${sourceChannel} order intake`,
      lines: extractedItems,
    },
    "deterministic-parser"
  );
}

const GeminiOrderSchema = z.object({
  partnerName: z.string().min(1),
  plantCode: z.string().default("1048"),
  requestedDeliveryDate: z.string().default(""),
  currency: z.string().default("AED"),
  paymentTerms: z.string().default("Net 30"),
  referenceNote: z.string().default(""),
  lines: z
    .array(
      z.object({
        sku: z.string().default(""),
        description: z.string().min(1),
        quantity: z.number().positive(),
        uom: z.string().default("EA"),
        unitPrice: z.number().nonnegative().default(0),
        confidence: z.number().min(0).max(1).default(0.9),
      })
    )
    .min(1),
});

export async function extractErpOrderDraft(options: {
  rawText?: string;
  pdfBase64?: string;
  sourceChannel: "WhatsApp" | "Excel / CSV" | "PDF / Email";
  targetDocType: "ME21N_PO" | "VA01_SO";
}): Promise<ErpOrderDraft> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (apiKey && (options.pdfBase64 || (options.rawText && options.sourceChannel !== "Excel / CSV"))) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const instruction = `Extract an SAP ${
        options.targetDocType === "VA01_SO" ? "VA01 Sales Order" : "ME21N Purchase Order"
      } draft from the input.
CRITICAL RULES:
- Return strictly valid JSON (no markdown fences) matching:
{
  "partnerName": "vendor or customer name",
  "plantCode": "e.g. 1048",
  "requestedDeliveryDate": "YYYY-MM-DD or empty string",
  "currency": "3-letter code e.g. AED, QAR, SAR, USD",
  "paymentTerms": "e.g. Net 30",
  "referenceNote": "short reference",
  "lines": [
    { "sku": "code or empty string if missing", "description": "item name", "quantity": 10, "uom": "CS|BOX|EA|PAL|KG|BAG", "unitPrice": 25.5, "confidence": 0.95 }
  ]
}
- Never invent a SKU or unitPrice if not stated in the source (leave sku "" and unitPrice 0).`;

      const contents = options.pdfBase64
        ? [
            { text: instruction },
            { inlineData: { mimeType: "application/pdf", data: options.pdfBase64 } },
          ]
        : `${instruction}\n\n=== SOURCE (${options.sourceChannel}) ===\n${options.rawText}`;

      const res = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents,
        config: { temperature: 0.1, responseMimeType: "application/json" },
      });

      const raw = (res.text ?? "").replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
      const parsed = GeminiOrderSchema.parse(JSON.parse(raw));
      return finalizeDraft(
        {
          ...parsed,
          documentType: options.targetDocType,
          sourceChannel: options.sourceChannel,
        },
        "live-gemini"
      );
    } catch {
      // Fall back to deterministic parser below
    }
  }

  return parseOrderTextDeterministically(
    options.rawText || "",
    options.sourceChannel,
    options.targetDocType
  );
}
