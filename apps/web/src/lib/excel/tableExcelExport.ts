import ExcelJS from 'exceljs';

export interface ExcelColumnSpec<T> {
  key: string;
  header: string;
  width?: number;
  align?: 'left' | 'center' | 'right';
  numFmt?: string;
  value: (row: T) => string | number | null | undefined;
}

export interface TableExcelExportOptions<T> {
  filename: string;
  sheetName: string;
  columns: ExcelColumnSpec<T>[];
  rows: T[];
  summaryLines?: Array<{ label: string; value: string | number }>;
}

/**
 * Exports table rows to a cleanly styled .xlsx workbook using ExcelJS.
 * Preserves numeric cell types, formats headers in FinTrack navy, freezes row 1,
 * and enables auto-filter.
 */
export async function exportTableToExcel<T>({
  filename,
  sheetName,
  columns,
  rows,
  summaryLines,
}: TableExcelExportOptions<T>): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'FinTrack';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(sheetName.slice(0, 31) || 'Data', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  sheet.columns = columns.map((col) => ({
    header: col.header,
    key: col.key,
    width: col.width || Math.max(14, Math.min(34, col.header.length + 6)),
  }));

  // Style header row
  const headerRow = sheet.getRow(1);
  headerRow.height = 24;
  headerRow.eachCell((cell, colNumber) => {
    const spec = columns[colNumber - 1];
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B1B3F' } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: spec?.align || 'left',
      wrapText: false,
    };
    cell.border = {
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });

  // Populate data rows
  rows.forEach((item) => {
    const record: Record<string, string | number | null> = {};
    columns.forEach((col) => {
      const val = col.value(item);
      record[col.key] = val === undefined ? null : val;
    });
    const added = sheet.addRow(record);
    added.eachCell((cell, colNumber) => {
      const spec = columns[colNumber - 1];
      cell.font = { size: 10.5, color: { argb: 'FF0F172A' } };
      cell.alignment = {
        vertical: 'middle',
        horizontal: spec?.align || (typeof cell.value === 'number' ? 'right' : 'left'),
      };
      if (spec?.numFmt && typeof cell.value === 'number') {
        cell.numFmt = spec.numFmt;
      }
      cell.border = {
        bottom: { style: 'hair', color: { argb: 'FFE2E8F0' } },
      };
    });
  });

  if (rows.length > 0 && columns.length > 0) {
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: rows.length + 1, column: columns.length },
    };
  }

  // Optional summary lines (used for Trades; omitted for Closing Rates)
  if (summaryLines && summaryLines.length > 0) {
    sheet.addRow({});
    summaryLines.forEach((line) => {
      const sRow = sheet.addRow([line.label, line.value]);
      sRow.getCell(1).font = { bold: true, size: 10.5, color: { argb: 'FF334155' } };
      sRow.getCell(2).font = { bold: true, size: 10.5, color: { argb: 'FF0F172A' } };
      sRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      sRow.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
