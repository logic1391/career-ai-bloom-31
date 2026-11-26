// Browser-side resume text extraction (PDF + DOCX). Nothing is sent to a server here.

interface PdfTextItem {
  str?: string;
  hasEOL?: boolean;
}

async function extractPdf(file: File): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")) as { default: string };
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    // Keep pdf.js end-of-line markers so section headings stay on their own lines,
    // which the parser relies on.
    pages.push(
      (content.items as PdfTextItem[])
        .map((it) => (it.str ?? "") + (it.hasEOL ? "\n" : " "))
        .join(""),
    );
  }
  return pages.join("\n");
}

async function extractDocx(file: File): Promise<string> {
  // @ts-expect-error mammoth ships no types for its browser build
  const mammoth = (await import("mammoth/mammoth.browser")) as {
    extractRawText: (o: { arrayBuffer: ArrayBuffer }) => Promise<{ value: string }>;
  };
  const res = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return res.value;
}

export async function extractResumeText(file: File): Promise<string> {
  const ext = file.name.split(".").pop()?.toLowerCase();
  let text: string;
  try {
    if (ext === "pdf") text = await extractPdf(file);
    else if (ext === "docx") text = await extractDocx(file);
    else throw new Error("Unsupported file. Please upload a PDF or DOCX.");
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("Unsupported")) throw err;
    throw new Error("Could not read this file. It may be corrupted or password-protected.");
  }
  const normalized = text
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (normalized.length < 30) {
    throw new Error(
      "Couldn't extract text from this file. Scanned/image-only resumes are not supported yet; please upload a text-based PDF or DOCX.",
    );
  }
  return normalized;
}
