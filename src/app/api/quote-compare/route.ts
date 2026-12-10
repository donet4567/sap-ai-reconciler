import { NextResponse } from "next/server";
import {
  SAMPLE_QUOTE_SCENARIOS,
  SupportedCurrency,
  SupportedCurrencyEnum,
  VendorQuoteInput,
  parseRawQuotesText,
  runVendorQuoteComparison,
} from "@/lib/quote-comparator";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      useSample?: "beverages" | "pos_hardware";
      baseCurrency?: SupportedCurrency;
      quotes?: VendorQuoteInput[];
      rawQuotesText?: string;
      customFx?: Partial<Record<SupportedCurrency, number>>;
    };

    const baseCurrency = SupportedCurrencyEnum.safeParse(body.baseCurrency).success
      ? (body.baseCurrency as SupportedCurrency)
      : body.useSample && SAMPLE_QUOTE_SCENARIOS[body.useSample]
      ? SAMPLE_QUOTE_SCENARIOS[body.useSample].baseCurrency
      : "AED";

    let quotes: VendorQuoteInput[];
    if (body.rawQuotesText && body.rawQuotesText.trim().length > 0) {
      quotes = parseRawQuotesText(body.rawQuotesText);
      if (quotes.length === 0) {
        return NextResponse.json(
          {
            error:
              'Could not detect currency & prices. Format each line like: "Vendor A | AED 31.50 per carton (24 ea) x 200 | freight 150 | duty 0% | 2 days | Net 45"',
          },
          { status: 400 }
        );
      }
    } else if (Array.isArray(body.quotes) && body.quotes.length > 0) {
      quotes = body.quotes;
    } else if (body.useSample && SAMPLE_QUOTE_SCENARIOS[body.useSample]) {
      quotes = SAMPLE_QUOTE_SCENARIOS[body.useSample].quotes;
    } else {
      quotes = SAMPLE_QUOTE_SCENARIOS.beverages.quotes;
    }

    const report = await runVendorQuoteComparison({
      quotes,
      baseCurrency,
      customFx: body.customFx,
    });

    return NextResponse.json(report, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to compare vendor quotes.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
