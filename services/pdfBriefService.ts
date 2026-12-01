import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

if (typeof window !== 'undefined' && GlobalWorkerOptions) {
  GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

export interface ExtractedPdfContent {
  mode: 'text' | 'image';
  text: string;
  imageBase64?: string;
  mimeType?: string;
  pageCount: number;
}

const MAX_PAGES_TO_PARSE = 12;
const MAX_EXTRACTED_CHARS = 14000;

export async function extractContentFromPdfFile(file: File): Promise<ExtractedPdfContent> {
  if (!file) {
    throw new Error('No PDF file provided.');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('PDF file is too large (max 12MB).');
  }

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;

  try {
    const pageCount = pdf.numPages || 1;
    const pagesToRead = Math.min(pageCount, MAX_PAGES_TO_PARSE);

    const pageTexts: string[] = [];
    for (let pageNum = 1; pageNum <= pagesToRead; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      const lines = content.items
        .map((item: any) => (typeof item?.str === 'string' ? item.str : ''))
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (lines) {
        pageTexts.push(lines);
      }
    }

    const combinedText = pageTexts.join('\n\n').slice(0, MAX_EXTRACTED_CHARS).trim();
    if (combinedText.length >= 40) {
      return {
        mode: 'text',
        text: combinedText,
        pageCount,
      };
    }

    // Fallback for screenshot / scanned image-only PDFs: render page 1 to a compact JPEG
    const firstPage = await pdf.getPage(1);
    const baseViewport = firstPage.getViewport({ scale: 1 });
    const targetWidth = Math.min(1400, Math.max(900, baseViewport.width));
    const scale = targetWidth / Math.max(1, baseViewport.width);
    const viewport = firstPage.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize canvas to read image-based PDF.');
    }

    await firstPage.render({
      canvasContext: ctx,
      viewport,
      canvas,
    } as any).promise;

    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    const base64 = dataUrl.split(',')[1] || '';
    if (!base64) {
      throw new Error('Could not extract readable text or visuals from this PDF.');
    }

    return {
      mode: 'image',
      text: combinedText,
      imageBase64: base64,
      mimeType: 'image/jpeg',
      pageCount,
    };
  } finally {
    await loadingTask.destroy().catch(() => {});
  }
}
