"use client";

/**
 * Extracts plain text on-device from .txt, .md, .docx, and .pdf files without uploading to any server.
 */
export async function extractTextFromFile(file: File): Promise<string> {
  const name = file.name.toLowerCase();

  if (name.endsWith(".txt") || name.endsWith(".md") || name.endsWith(".csv") || name.endsWith(".json")) {
    return await file.text();
  }

  if (name.endsWith(".docx")) {
    const buffer = await file.arrayBuffer();
    const xml = await extractDocxDocumentXml(new Uint8Array(buffer));
    if (!xml) {
      throw new Error("Could not read word/document.xml from this .docx file.");
    }
    return xml
      .replace(/<\/w:p>/g, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/[ \t]+/g, " ")
      .replace(/\n\s+/g, "\n")
      .trim();
  }

  if (name.endsWith(".pdf")) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const raw = new TextDecoder("latin1").decode(bytes);
    const matches = Array.from(raw.matchAll(/\(([^()\\]{3,200})\)/g)).map((m) => m[1]);
    const extracted = matches.join(" ").replace(/\s+/g, " ").trim();
    if (extracted.length < 20) {
      throw new Error(
        "This PDF appears scanned or compressed. Please paste the client text directly."
      );
    }
    return extracted;
  }

  throw new Error("Unsupported file type. Please upload .txt, .md, .docx, or .pdf.");
}

async function extractDocxDocumentXml(bytes: Uint8Array): Promise<string | null> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 0;

  while (offset + 30 < bytes.length) {
    // Local file header signature: 0x04034b50
    if (view.getUint32(offset, true) !== 0x04034b50) {
      offset += 1;
      continue;
    }
    const compression = view.getUint16(offset + 8, true);
    const compressedSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLen + extraLen;
    const fileName = new TextDecoder().decode(bytes.subarray(nameStart, nameStart + nameLen));

    if (fileName === "word/document.xml" && compressedSize > 0 && dataStart + compressedSize <= bytes.length) {
      const slice = bytes.subarray(dataStart, dataStart + compressedSize);
      if (compression === 0) {
        return new TextDecoder("utf-8").decode(slice);
      }
      if (compression === 8 && typeof DecompressionStream !== "undefined") {
        const ds = new DecompressionStream("deflate-raw");
        const writer = ds.writable.getWriter();
        await writer.write(new Uint8Array(slice));
        await writer.close();
        const decompressed = await new Response(ds.readable).arrayBuffer();
        return new TextDecoder("utf-8").decode(decompressed);
      }
    }
    offset = dataStart + Math.max(1, compressedSize);
  }
  return null;
}
