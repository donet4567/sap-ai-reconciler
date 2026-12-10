import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

export const SupportedCurrencyEnum = z.enum(["AED", "QAR", "SAR", "USD", "EUR", "INR"]);
export type SupportedCurrency = z.infer<typeof SupportedCurrencyEnum>;

/**
 * Reference FX rates expressed as units of currency per 1 USD (GCC-pegged + major trade currencies).
 */
export const DEFAULT_FX_PER_USD: Record<SupportedCurrency, number> = {
  USD: 1.0,
  AED: 3.6725,
  QAR: 3.64,
  SAR: 3.75,
  EUR: 0.92,
  INR: 84.5,
};

export const VendorQuoteInputSchema = z.object({
  id: z.string().min(1).optional(),
  vendorName: z.string().min(1),
  originRegion: z.string().default("GCC"),
  itemDescription: z.string().min(1),
  currency: SupportedCurrencyEnum.default("AED"),
  packLabel: z.string().default("CS"), // EA, BOX, CS, PAL
  unitsPerPack: z.number().positive().default(1),
  packsQuoted: z.number().positive(),
  pricePerPack: z.number().positive(),
  freightTotal: z.number().nonnegative().default(0),
  dutyAndHandlingPct: z.number().min(0).max(50).default(0),
  leadTimeDays: z.number().int().positive().default(5),
  paymentTerms: z.string().default("Net 30"),
  incoterm: z.string().default("DDP"),
});

export type VendorQuoteInput = z.infer<typeof VendorQuoteInputSchema>;

export interface NormalizedVendorQuote {
  id: string;
  input: VendorQuoteInput;
  baseCurrency: SupportedCurrency;
  fxRateToBase: number;
  totalBaseUnits: number;
  merchandiseOriginal: number;
  merchandiseInBase: number;
  freightInBase: number;
  dutyInBase: number;
  totalLandedCostBase: number;
  landedCostPerUnitBase: number;
  savingsVsHighestTotal: number;
  savingsPctVsHighest: number;
  weightedScore: number; // 0 - 100
  rank: number;
  badges: string[];
}

export interface QuoteComparisonReport {
  generatedAt: string;
  mode: "live-gemini" | "deterministic";
  baseCurrency: SupportedCurrency;
  fxRatesUsed: Record<SupportedCurrency, number>;
  winnerId: string;
  winnerVendor: string;
  lowestUnitCostVendor: string;
  fastestDeliveryVendor: string;
  maxSavingsBase: number;
  maxSavingsPct: number;
  awardMemo: string;
  quotes: NormalizedVendorQuote[];
}

export const SAMPLE_QUOTE_SCENARIOS: Record<
  "beverages" | "pos_hardware",
  {
    title: string;
    baseCurrency: SupportedCurrency;
    quotes: VendorQuoteInput[];
  }
> = {
  beverages: {
    title: "GCC Hypermarket Beverage Restock (AED vs USD vs EUR)",
    baseCurrency: "AED",
    quotes: [
      {
        id: "VQ-01",
        vendorName: "Al Noor Gulf Beverages (Dubai)",
        originRegion: "UAE Local",
        itemDescription: "Sparkling Mineral Water 330ml",
        currency: "AED",
        packLabel: "Carton (24 EA)",
        unitsPerPack: 24,
        packsQuoted: 200,
        pricePerPack: 31.5,
        freightTotal: 150,
        dutyAndHandlingPct: 0,
        leadTimeDays: 2,
        paymentTerms: "Net 45",
        incoterm: "DDP",
      },
      {
        id: "VQ-02",
        vendorName: "EuroSource Beverage Export (Milan)",
        originRegion: "Italy Import",
        itemDescription: "Sparkling Mineral Water 330ml",
        currency: "EUR",
        packLabel: "Case (12 EA)",
        unitsPerPack: 12,
        packsQuoted: 400,
        pricePerPack: 3.35,
        freightTotal: 290,
        dutyAndHandlingPct: 5,
        leadTimeDays: 14,
        paymentTerms: "Net 30",
        incoterm: "CIF",
      },
      {
        id: "VQ-03",
        vendorName: "Pacific Wholesale Traders (Jebel Ali FTZ)",
        originRegion: "Free Zone",
        itemDescription: "Sparkling Mineral Water 330ml",
        currency: "USD",
        packLabel: "Pallet (120 EA)",
        unitsPerPack: 120,
        packsQuoted: 40,
        pricePerPack: 37.0,
        freightTotal: 95,
        dutyAndHandlingPct: 5,
        leadTimeDays: 4,
        paymentTerms: "Net 60",
        incoterm: "DAP",
      },
    ],
  },
  pos_hardware: {
    title: "48-Lane Retail POS Barcode Scanners (QAR vs USD vs SAR)",
    baseCurrency: "QAR",
    quotes: [
      {
        id: "HW-01",
        vendorName: "Doha Retail Tech Systems WLL",
        originRegion: "Qatar Local",
        itemDescription: "2D Omni-Directional POS Barcode Scanner",
        currency: "QAR",
        packLabel: "Single Unit (1 EA)",
        unitsPerPack: 1,
        packsQuoted: 50,
        pricePerPack: 610,
        freightTotal: 0,
        dutyAndHandlingPct: 0,
        leadTimeDays: 2,
        paymentTerms: "Net 45",
        incoterm: "DDP",
      },
      {
        id: "HW-02",
        vendorName: "Global AutoID Distributors (USA)",
        originRegion: "US Export",
        itemDescription: "2D Omni-Directional POS Barcode Scanner",
        currency: "USD",
        packLabel: "Box (5 EA)",
        unitsPerPack: 5,
        packsQuoted: 10,
        pricePerPack: 730,
        freightTotal: 280,
        dutyAndHandlingPct: 5,
        leadTimeDays: 11,
        paymentTerms: "Prepaid",
        incoterm: "CIF",
      },
      {
        id: "HW-03",
        vendorName: "Riyadh Enterprise POS Solutions",
        originRegion: "Saudi GCC",
        itemDescription: "2D Omni-Directional POS Barcode Scanner",
        currency: "SAR",
        packLabel: "Master Pack (10 EA)",
        unitsPerPack: 10,
        packsQuoted: 5,
        pricePerPack: 5750,
        freightTotal: 450,
        dutyAndHandlingPct: 0,
        leadTimeDays: 5,
        paymentTerms: "Net 30",
        incoterm: "DAP",
      },
    ],
  },
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function paymentTermsScore(terms: string): number {
  const t = terms.toLowerCase();
  if (t.includes("60")) return 100;
  if (t.includes("45")) return 85;
  if (t.includes("30")) return 70;
  if (t.includes("15")) return 50;
  if (t.includes("cod") || t.includes("prepaid") || t.includes("advance")) return 30;
  return 65;
}

export function convertCurrency(
  amount: number,
  from: SupportedCurrency,
  to: SupportedCurrency,
  fxPerUsd: Record<SupportedCurrency, number> = DEFAULT_FX_PER_USD
): { converted: number; rate: number } {
  const rate = fxPerUsd[to] / fxPerUsd[from];
  return {
    converted: round2(amount * rate),
    rate: round4(rate),
  };
}

/**
 * Pure deterministic multi-currency, multi-UOM landed-cost vendor quote comparator.
 */
export function compareVendorQuotesDeterministic(
  rawQuotes: VendorQuoteInput[],
  baseCurrency: SupportedCurrency = "AED",
  customFx?: Partial<Record<SupportedCurrency, number>>
): Omit<QuoteComparisonReport, "mode" | "awardMemo"> {
  if (rawQuotes.length === 0) {
    throw new Error("Provide at least one vendor quote to compare.");
  }

  const fxRatesUsed: Record<SupportedCurrency, number> = {
    ...DEFAULT_FX_PER_USD,
    ...(customFx ?? {}),
  };

  const preliminary = rawQuotes.map((q, idx) => {
    const input = VendorQuoteInputSchema.parse(q);
    const id = input.id || `VQ-${String(idx + 1).padStart(2, "0")}`;
    const totalBaseUnits = round2(input.packsQuoted * input.unitsPerPack);
    const merchandiseOriginal = round2(input.packsQuoted * input.pricePerPack);

    const { converted: merchandiseInBase, rate: fxRateToBase } = convertCurrency(
      merchandiseOriginal,
      input.currency,
      baseCurrency,
      fxRatesUsed
    );
    const { converted: freightInBase } = convertCurrency(
      input.freightTotal,
      input.currency,
      baseCurrency,
      fxRatesUsed
    );
    const dutyInBase = round2(
      (merchandiseInBase + freightInBase) * (input.dutyAndHandlingPct / 100)
    );
    const totalLandedCostBase = round2(merchandiseInBase + freightInBase + dutyInBase);
    const landedCostPerUnitBase = round4(totalLandedCostBase / totalBaseUnits);

    return {
      id,
      input,
      baseCurrency,
      fxRateToBase,
      totalBaseUnits,
      merchandiseOriginal,
      merchandiseInBase,
      freightInBase,
      dutyInBase,
      totalLandedCostBase,
      landedCostPerUnitBase,
    };
  });

  const minUnitCost = Math.min(...preliminary.map((p) => p.landedCostPerUnitBase));
  const maxUnitCost = Math.max(...preliminary.map((p) => p.landedCostPerUnitBase));
  const minLead = Math.min(...preliminary.map((p) => p.input.leadTimeDays));
  const maxLead = Math.max(...preliminary.map((p) => p.input.leadTimeDays));

  // Normalize savings against highest comparable unit cost * vendor's base units
  const scored = preliminary.map((p) => {
    const highestEquivalentTotal = round2(maxUnitCost * p.totalBaseUnits);
    const savingsVsHighestTotal = round2(Math.max(0, highestEquivalentTotal - p.totalLandedCostBase));
    const savingsPctVsHighest =
      maxUnitCost > 0
        ? round2(Math.max(0, ((maxUnitCost - p.landedCostPerUnitBase) / maxUnitCost) * 100))
        : 0;

    // Transparent weighted score: 65% Landed Unit Cost + 20% Lead Time + 15% Payment Terms
    const priceScore =
      maxUnitCost === minUnitCost
        ? 100
        : round2(100 - ((p.landedCostPerUnitBase - minUnitCost) / (maxUnitCost - minUnitCost)) * 60);
    const leadScore =
      maxLead === minLead
        ? 100
        : round2(100 - ((p.input.leadTimeDays - minLead) / (maxLead - minLead)) * 70);
    const termScore = paymentTermsScore(p.input.paymentTerms);

    const weightedScore = round2(priceScore * 0.65 + leadScore * 0.2 + termScore * 0.15);

    const badges: string[] = [];
    if (p.landedCostPerUnitBase === minUnitCost) badges.push("Lowest Landed Cost");
    if (p.input.leadTimeDays === minLead) badges.push("Fastest Delivery");
    if (termScore >= 85) badges.push(`Strong Terms (${p.input.paymentTerms})`);

    return {
      ...p,
      savingsVsHighestTotal,
      savingsPctVsHighest,
      weightedScore,
      rank: 0,
      badges,
    };
  });

  // Sort by weightedScore descending (tie-break by lower landedCostPerUnitBase)
  scored.sort(
    (a, b) =>
      b.weightedScore - a.weightedScore || a.landedCostPerUnitBase - b.landedCostPerUnitBase
  );

  const quotes: NormalizedVendorQuote[] = scored.map((item, idx) => ({
    ...item,
    rank: idx + 1,
    badges: idx === 0 ? ["Recommended Award", ...item.badges] : item.badges,
  }));

  const winner = quotes[0];
  const lowestUnit = [...quotes].sort((a, b) => a.landedCostPerUnitBase - b.landedCostPerUnitBase)[0];
  const fastest = [...quotes].sort((a, b) => a.input.leadTimeDays - b.input.leadTimeDays)[0];

  return {
    generatedAt: new Date().toISOString(),
    baseCurrency,
    fxRatesUsed,
    winnerId: winner.id,
    winnerVendor: winner.input.vendorName,
    lowestUnitCostVendor: lowestUnit.input.vendorName,
    fastestDeliveryVendor: fastest.input.vendorName,
    maxSavingsBase: lowestUnit.savingsVsHighestTotal,
    maxSavingsPct: lowestUnit.savingsPctVsHighest,
    quotes,
  };
}

/**
 * Deterministic parser for messy pasted raw vendor quotes (1 quote per line or block).
 */
export function parseRawQuotesText(rawText: string): VendorQuoteInput[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const parsed: VendorQuoteInput[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Expect pattern like: "Vendor A | AED 31.50 per carton (24 units) x 200 | freight 150 | duty 0% | 2 days | Net 45"
    const currMatch = line.match(/\b(AED|QAR|SAR|USD|EUR|INR)\b/i);
    const priceMatch = line.match(/(?:AED|QAR|SAR|USD|EUR|INR)\s*(\d+(?:\.\d+)?)/i);
    if (!currMatch || !priceMatch) continue;

    const currency = currMatch[1].toUpperCase() as SupportedCurrency;
    const pricePerPack = Number(priceMatch[1]);
    const vendorName = line.split(/[|:\-–]/)[0]?.trim() || `Vendor ${parsed.length + 1}`;
    const unitsPerPackMatch = line.match(/(\d+)\s*(?:ea|units?|pcs?)\b/i);
    const packsMatch = line.match(/(?:x|qty|packs?|ctns?|cases?|pallets?)\s*(\d+)/i);
    const freightMatch = line.match(/(?:freight|shipping)\s*(?:AED|QAR|SAR|USD|EUR|INR)?\s*(\d+(?:\.\d+)?)/i);
    const dutyMatch = line.match(/(?:duty|tax|customs)\s*(\d+(?:\.\d+)?)%/i);
    const leadMatch = line.match(/(\d+)\s*(?:days?|d)\b/i);
    const termsMatch = line.match(/\b(Net\s*\d+|Prepaid|COD)\b/i);

    const unitsPerPack = unitsPerPackMatch ? Number(unitsPerPackMatch[1]) : 1;
    const packsQuoted = packsMatch ? Number(packsMatch[1]) : 100;

    parsed.push({
      id: `PQ-${String(parsed.length + 1).padStart(2, "0")}`,
      vendorName,
      originRegion: "Quoted",
      itemDescription: "Normalized Quoted Item",
      currency,
      packLabel: unitsPerPack > 1 ? `Pack (${unitsPerPack} EA)` : "Single Unit (1 EA)",
      unitsPerPack,
      packsQuoted,
      pricePerPack,
      freightTotal: freightMatch ? Number(freightMatch[1]) : 0,
      dutyAndHandlingPct: dutyMatch ? Number(dutyMatch[1]) : 0,
      leadTimeDays: leadMatch ? Number(leadMatch[1]) : 5,
      paymentTerms: termsMatch ? termsMatch[1] : "Net 30",
      incoterm: "DDP",
    });
  }

  return parsed;
}

export async function runVendorQuoteComparison(options: {
  quotes: VendorQuoteInput[];
  baseCurrency: SupportedCurrency;
  customFx?: Partial<Record<SupportedCurrency, number>>;
}): Promise<QuoteComparisonReport> {
  const base = compareVendorQuotesDeterministic(
    options.quotes,
    options.baseCurrency,
    options.customFx
  );
  const winner = base.quotes[0];
  let mode: "live-gemini" | "deterministic" = "deterministic";

  let awardMemo = `Procurement Recommendation — Award PO to ${winner.input.vendorName} (Weighted Score: ${winner.weightedScore}/100). Normalized to ${base.baseCurrency}, landed cost is ${base.baseCurrency} ${winner.landedCostPerUnitBase.toFixed(2)}/unit (${base.baseCurrency} ${winner.totalLandedCostBase.toLocaleString("en-US", { minimumFractionDigits: 2 })} total across ${winner.totalBaseUnits} base units), delivering ${winner.savingsPctVsHighest.toFixed(1)}% savings (${base.baseCurrency} ${winner.savingsVsHighestTotal.toFixed(2)}) vs. the highest quote with ${winner.input.leadTimeDays}-day lead time and ${winner.input.paymentTerms} terms.`;

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const table = base.quotes
        .map(
          (q) =>
            `#${q.rank} ${q.input.vendorName} (${q.input.currency} ${q.input.pricePerPack}/${q.input.packLabel}) -> Normalized: ${base.baseCurrency} ${q.landedCostPerUnitBase.toFixed(2)}/EA, Total Landed: ${base.baseCurrency} ${q.totalLandedCostBase.toFixed(2)}, Lead: ${q.input.leadTimeDays}d, Terms: ${q.input.paymentTerms}, Score: ${q.weightedScore}/100`
        )
        .join("\n");

      const res = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: `You are a Senior GCC Procurement & ERP Manager. Write a concise 2-3 sentence management award justification memo using ONLY these exact deterministic normalized figures (do not alter numbers):\n\nBase Currency: ${base.baseCurrency}\n${table}`,
        config: { temperature: 0.1 },
      });
      const text = res.text?.trim();
      if (text && text.length > 30) {
        awardMemo = text;
        mode = "live-gemini";
      }
    } catch {
      // Safe deterministic fallback
    }
  }

  return {
    ...base,
    mode,
    awardMemo,
  };
}
