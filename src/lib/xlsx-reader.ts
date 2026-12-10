import zlib from "node:zlib";

/**
 * Zero-dependency ZIP/XLSX reader using Node's built-in zlib so Excel (.xlsx) uploads
 * work cleanly without adding external packages or altering package-lock.json.
 */
function unzipEntries(buffer: Buffer): Map<string, Buffer> {
  const entries = new Map<string, Buffer>();

  // Locate End of Central Directory (EOCD) signature 0x06054b50 from the tail
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65558); i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) return entries;

  const centralDirSize = buffer.readUInt32LE(eocdOffset + 12);
  const centralDirOffset = buffer.readUInt32LE(eocdOffset + 16);
  let cursor = centralDirOffset;
  const end = centralDirOffset + centralDirSize;

  while (cursor + 46 <= end && cursor + 46 <= buffer.length) {
    if (buffer.readUInt32LE(cursor) !== 0x02014b50) break;

    const compressionMethod = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const fileNameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = buffer.readUInt32LE(cursor + 42);

    const fileName = buffer
      .subarray(cursor + 46, cursor + 46 + fileNameLength)
      .toString("utf-8");

    cursor += 46 + fileNameLength + extraLength + commentLength;

    if (localHeaderOffset + 30 > buffer.length) continue;
    if (buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) continue;

    const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const rawSlice = buffer.subarray(dataStart, dataStart + compressedSize);

    try {
      if (compressionMethod === 0) {
        entries.set(fileName, rawSlice);
      } else if (compressionMethod === 8) {
        entries.set(fileName, zlib.inflateRawSync(rawSlice));
      }
    } catch {
      // Skip malformed entry
    }
  }

  return entries;
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function colRefToIndex(ref: string): number {
  const letters = ref.replace(/[^A-Z]/gi, "").toUpperCase();
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, idx - 1);
}

/**
 * Extracts the first worksheet of an .xlsx buffer as clean CSV-formatted text.
 */
export function extractTextFromXlsx(buffer: Buffer): string {
  const entries = unzipEntries(buffer);
  if (entries.size === 0) {
    throw new Error("Unable to read XLSX archive. Please upload a valid .xlsx or .csv file.");
  }

  // Shared strings table
  const sharedStrings: string[] = [];
  const sharedXml = entries.get("xl/sharedStrings.xml")?.toString("utf-8");
  if (sharedXml) {
    const siMatches = sharedXml.match(/<si[\s\S]*?<\/si>/g) ?? [];
    for (const si of siMatches) {
      const tParts = Array.from(si.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)).map((m) =>
        decodeXmlEntities(m[1])
      );
      sharedStrings.push(tParts.join(""));
    }
  }

  // First worksheet
  const sheetKey =
    Array.from(entries.keys())
      .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
      .sort()[0] ?? "xl/worksheets/sheet1.xml";

  const sheetXml = entries.get(sheetKey)?.toString("utf-8");
  if (!sheetXml) {
    throw new Error("No worksheet found inside the uploaded Excel file.");
  }

  const rows: string[][] = [];
  const rowMatches = sheetXml.match(/<row[^>]*>[\s\S]*?<\/row>/g) ?? [];

  for (const rowXml of rowMatches) {
    const rowCells: string[] = [];
    const cellMatches = rowXml.match(/<c\b[^>]*>[\s\S]*?<\/c>/g) ?? [];
    for (const cellXml of cellMatches) {
      const refMatch = cellXml.match(/\br="([A-Z]+\d+)"/i);
      const typeMatch = cellXml.match(/\bt="([^"]+)"/i);
      const colIdx = refMatch ? colRefToIndex(refMatch[1]) : rowCells.length;
      const cellType = typeMatch?.[1] ?? "";

      let value = "";
      if (cellType === "inlineStr") {
        const inlineParts = Array.from(cellXml.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)).map((m) =>
          decodeXmlEntities(m[1])
        );
        value = inlineParts.join("");
      } else {
        const vMatch = cellXml.match(/<v>([\s\S]*?)<\/v>/);
        const raw = vMatch ? decodeXmlEntities(vMatch[1]) : "";
        if (cellType === "s") {
          value = sharedStrings[Number(raw)] ?? "";
        } else {
          value = raw;
        }
      }

      while (rowCells.length < colIdx) rowCells.push("");
      rowCells[colIdx] = value.trim();
    }

    if (rowCells.some((c) => c.length > 0)) {
      rows.push(rowCells);
    }
  }

  if (rows.length === 0) {
    throw new Error("The uploaded Excel sheet appears to be empty.");
  }

  return rows
    .map((cells) =>
      cells
        .map((c) => (c.includes(",") || c.includes('"') ? `"${c.replace(/"/g, '""')}"` : c))
        .join(",")
    )
    .join("\n");
}

/**
 * Lightweight fallback text extractor for uncompressed/simple PDFs when GEMINI_API_KEY is not set.
 */
export function extractFallbackTextFromPdf(buffer: Buffer): string {
  const latin = buffer.toString("latin1");
  const pieces: string[] = [];

  // Pull text inside PDF literal strings (...) within BT ... ET blocks
  const btBlocks = latin.match(/BT[\s\S]*?ET/g) ?? [];
  for (const block of btBlocks) {
    const strMatches = block.match(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g) ?? [];
    for (const s of strMatches) {
      const cleaned = s
        .slice(1, -1)
        .replace(/\\n/g, "\n")
        .replace(/\\r/g, " ")
        .replace(/\\t/g, " ")
        .replace(/\\\(/g, "(")
        .replace(/\\\)/g, ")")
        .replace(/\\\\/g, "\\");
      if (/[A-Za-z0-9]/.test(cleaned)) {
        pieces.push(cleaned);
      }
    }
  }

  // Also try inflating FlateDecode streams for standard text PDFs
  if (pieces.length < 3) {
    const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
    let m: RegExpExecArray | null;
    while ((m = streamRegex.exec(latin)) !== null) {
      try {
        const rawBuf = Buffer.from(m[1], "latin1");
        const inflated = zlib.inflateSync(rawBuf).toString("latin1");
        const strs = inflated.match(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g) ?? [];
        for (const s of strs) {
          const cleaned = s
            .slice(1, -1)
            .replace(/\\\(/g, "(")
            .replace(/\\\)/g, ")")
            .replace(/\\\\/g, "\\");
          if (/[A-Za-z0-9]/.test(cleaned)) pieces.push(cleaned);
        }
      } catch {
        // Non-deflate stream (image/font)
      }
    }
  }

  return pieces.join(" ").replace(/\s+/g, " ").trim();
}
