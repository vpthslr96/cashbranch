import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
}

export interface PdfRow {
  page: number;
  y: number;
  items: PdfTextItem[];
  text: string;
}

export async function readPdfRows(buffer: ArrayBuffer): Promise<PdfRow[]> {
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;
  const allRows: PdfRow[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();

    const items: PdfTextItem[] = [];
    for (const rawItem of content.items) {
      if ('str' in rawItem && rawItem.str.trim()) {
        const transform = rawItem.transform as number[];
        items.push({
          str: rawItem.str,
          x: transform[4] ?? 0,
          y: transform[5] ?? 0,
          width: typeof rawItem.width === 'number' ? rawItem.width : 0,
        });
      }
    }

    // Group items by Y coordinate (top-to-bottom), tolerance 3.5px
    items.sort((a, b) => b.y - a.y || a.x - b.x);

    const groups: PdfTextItem[][] = [];
    for (const item of items) {
      const lastGroup = groups[groups.length - 1];
      if (lastGroup && Math.abs(lastGroup[0].y - item.y) <= 3.5) {
        lastGroup.push(item);
      } else {
        groups.push([item]);
      }
    }

    for (const group of groups) {
      group.sort((a, b) => a.x - b.x);
      let text = '';
      for (let i = 0; i < group.length; i++) {
        const curr = group[i];
        const part = curr.str.trim();
        if (!part) continue;
        if (i > 0) {
          const prev = group[i - 1];
          const gap = curr.x - (prev.x + prev.width);
          text += gap > 6 ? '  ' : ' ';
        }
        text += part;
      }
      const trimmed = text.trim();
      if (trimmed) {
        allRows.push({
          page: pageNum,
          y: group[0].y,
          items: group,
          text: trimmed,
        });
      }
    }
  }

  return allRows;
}

export async function readPdfTextLines(buffer: ArrayBuffer): Promise<string[]> {
  const rows = await readPdfRows(buffer);
  return rows.map((r) => r.text);
}
