export interface ExcelWorkbookData {
  sheetNames: string[];
  sheets: Record<string, string[][]>;
  defaultSheet: string;
}

export async function readExcelWorkbook(buffer: ArrayBuffer): Promise<ExcelWorkbookData> {
  const XLSX = await import('xlsx');
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });

  const sheets: Record<string, string[][]> = {};
  let defaultSheet = workbook.SheetNames[0] ?? '';
  let maxRows = -1;

  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name];
    if (!sheet) continue;

    const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: false,
      defval: '',
    });

    const normalized = rawMatrix
      .map((row) =>
        (Array.isArray(row) ? row : []).map((cell) =>
          cell === null || cell === undefined ? '' : String(cell).trim(),
        ),
      )
      .filter((row) => row.some((c) => c.length > 0));

    sheets[name] = normalized;
    if (normalized.length > maxRows) {
      maxRows = normalized.length;
      defaultSheet = name;
    }
  }

  return {
    sheetNames: workbook.SheetNames.filter((n) => sheets[n] !== undefined),
    sheets,
    defaultSheet,
  };
}
