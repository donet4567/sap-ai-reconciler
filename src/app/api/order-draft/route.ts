import { NextResponse } from "next/server";
import { SAMPLE_ORDERS, extractErpOrderDraft } from "@/lib/order-automation";
import { extractFallbackTextFromPdf, extractTextFromXlsx } from "@/lib/xlsx-reader";

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      const targetDocType =
        formData.get("targetDocType") === "VA01_SO" ? "VA01_SO" : "ME21N_PO";

      if (!(file instanceof File)) {
        return NextResponse.json({ error: "Please attach a PDF, XLSX, CSV, or TXT file." }, { status: 400 });
      }

      const fileName = file.name.toLowerCase();
      const buffer = Buffer.from(await file.arrayBuffer());

      if (fileName.endsWith(".xlsx")) {
        const csvText = extractTextFromXlsx(buffer);
        const draft = await extractErpOrderDraft({
          rawText: csvText,
          sourceChannel: "Excel / CSV",
          targetDocType,
        });
        return NextResponse.json(draft, { status: 200 });
      }

      if (fileName.endsWith(".pdf")) {
        const pdfBase64 = buffer.toString("base64");
        const fallbackText = extractFallbackTextFromPdf(buffer);
        const draft = await extractErpOrderDraft({
          rawText: fallbackText,
          pdfBase64,
          sourceChannel: "PDF / Email",
          targetDocType,
        });
        return NextResponse.json(draft, { status: 200 });
      }

      // .csv / .tsv / .txt
      const text = buffer.toString("utf-8");
      const isCsv = fileName.endsWith(".csv") || text.includes(",");
      const draft = await extractErpOrderDraft({
        rawText: text,
        sourceChannel: isCsv ? "Excel / CSV" : "PDF / Email",
        targetDocType,
      });
      return NextResponse.json(draft, { status: 200 });
    }

    const body = (await request.json()) as {
      useSample?: "whatsapp" | "csv" | "email";
      rawText?: string;
      sourceChannel?: "WhatsApp" | "Excel / CSV" | "PDF / Email";
      targetDocType?: "ME21N_PO" | "VA01_SO";
    };

    if (body.useSample && SAMPLE_ORDERS[body.useSample]) {
      const sample = SAMPLE_ORDERS[body.useSample];
      const draft = await extractErpOrderDraft({
        rawText: sample.rawText,
        sourceChannel: sample.sourceChannel,
        targetDocType: body.targetDocType || sample.targetDocType,
      });
      return NextResponse.json(draft, { status: 200 });
    }

    const rawText = body.rawText?.trim() ?? "";
    if (!rawText) {
      return NextResponse.json(
        { error: "Paste a WhatsApp message, email, or CSV text — or load a 1-click sample." },
        { status: 400 }
      );
    }

    const draft = await extractErpOrderDraft({
      rawText,
      sourceChannel: body.sourceChannel || "WhatsApp",
      targetDocType: body.targetDocType || "ME21N_PO",
    });

    return NextResponse.json(draft, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to extract ERP order draft.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
