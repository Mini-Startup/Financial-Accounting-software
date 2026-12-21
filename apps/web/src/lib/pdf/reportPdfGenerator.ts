import jsPDF from 'jspdf';
import autoTable, { UserOptions } from 'jspdf-autotable';
import { formatDateToDDMMYY } from '@/utils/dateUtils';

export interface PdfExportKpi {
  label: string;
  value: string;
  color?: 'default' | 'green' | 'red';
}

export interface PdfExportGroup {
  groupTitle?: string;
  rows: (string | number)[][];
  subtotalRowIndices?: number[];
  subtotalRow?: (string | number)[];
  summaryBoxLines?: string[];
}

export interface PdfExportOptions {
  orientation?: 'landscape' | 'portrait';
  includeKpis?: boolean;
  includeSubtotals?: boolean;
  includeTotals?: boolean;
  reportTitle: string;
  reportSubtitle: string;
  periodLabel?: string;
  asOfDate?: string;
  filterSummary?: string[];
  kpis?: PdfExportKpi[];
  headers: string[];
  columnAlignments?: ('left' | 'center' | 'right')[];
  columnRoles?: ('text' | 'buy' | 'sell' | 'net' | 'pnl')[];
  columnWidths?: { [key: number]: number };
  groups: PdfExportGroup[];
  grandTotalRow?: (string | number)[];
  filename?: string;
}

export function generateReportPdf(options: PdfExportOptions): jsPDF {
  const orientation = options.orientation || 'portrait';
  const doc = new jsPDF({
    orientation,
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 28;

  // 1. BRAND TOP ACCENT BAR
  doc.setFillColor(38, 82, 200); // #2652C8 Brand Blue
  doc.rect(0, 0, pageWidth, 4, 'F');

  // 2. DOCUMENT HEADER (Rounded Container)
  let currentY = 18;
  const headerBoxHeight = 52;
  const usableWidth = pageWidth - margin * 2;

  doc.setFillColor(248, 250, 252); // slate-50
  doc.setDrawColor(226, 232, 240); // slate-200
  doc.roundedRect(margin, currentY, usableWidth, headerBoxHeight, 5, 5, 'FD');

  // Brand Name & Subtitle inside header box
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(38, 82, 200); // #2652C8
  doc.text('FINTRACK FINANCIAL SYSTEMS', margin + 12, currentY + 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139); // #64748B
  doc.text(options.reportSubtitle || 'INSTITUTIONAL ACCOUNTING & SETTLEMENT ENGINE', margin + 12, currentY + 26);

  // Report Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42); // #0F172A
  doc.text(options.reportTitle.toUpperCase(), margin + 12, currentY + 41);

  // Metadata Box on Right Side
  const metaRightX = margin + usableWidth - 12;
  const asOf = options.asOfDate ? formatDateToDDMMYY(options.asOfDate) : formatDateToDDMMYY(new Date());
  const now = new Date();
  const printTimestamp = `${formatDateToDDMMYY(now)} ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(38, 82, 200);
  doc.text(`${options.periodLabel || 'As of'}:`, metaRightX - 130, currentY + 16);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(asOf, metaRightX, currentY + 16, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(38, 82, 200);
  doc.text('Generated On:', metaRightX - 130, currentY + 27);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(printTimestamp, metaRightX, currentY + 27, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(38, 82, 200);
  doc.text('Layout:', metaRightX - 130, currentY + 38);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(`${orientation.toUpperCase()} · AUDITED`, metaRightX, currentY + 38, { align: 'right' });

  currentY += headerBoxHeight + 12;

  // 3. OPTIONAL KPI CARDS
  if (options.includeKpis !== false && options.kpis && options.kpis.length > 0) {
    const kpiCount = options.kpis.length;
    const cardGap = 10;
    const totalGap = cardGap * (kpiCount - 1);
    const usableWidth = pageWidth - margin * 2;
    const cardWidth = (usableWidth - totalGap) / kpiCount;
    const cardHeight = 36;

    options.kpis.forEach((kpi, idx) => {
      const cardX = margin + idx * (cardWidth + cardGap);

      // Card Background & Border
      doc.setFillColor(248, 250, 252); // slate-50
      doc.setDrawColor(226, 232, 240); // slate-200
      doc.roundedRect(cardX, currentY, cardWidth, cardHeight, 4, 4, 'FD');

      // Top color indicator strip
      let stripColor = [38, 82, 200]; // #2652C8 Brand blue default
      if (kpi.color === 'green') stripColor = [21, 128, 61];
      if (kpi.color === 'red') stripColor = [225, 29, 72];

      doc.setFillColor(stripColor[0], stripColor[1], stripColor[2]);
      doc.roundedRect(cardX, currentY, cardWidth, 2.5, 2, 2, 'F');

      // KPI Label
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text(kpi.label.toUpperCase(), cardX + 8, currentY + 13);

      // KPI Value
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      if (kpi.color === 'green') doc.setTextColor(22, 163, 74);
      else if (kpi.color === 'red') doc.setTextColor(220, 38, 38);
      else doc.setTextColor(15, 23, 42);

      doc.text(kpi.value, cardX + 8, currentY + 28);
    });

    currentY += cardHeight + 14;
  }

  // 4. BUILD TABLE BODY WITH GROUPS, SUBTOTALS & GRAND TOTAL
  const colCount = options.headers.length;
  const tableBody: any[][] = [];

  options.groups.forEach((group, groupIdx) => {
    // Group Header Row
    if (group.groupTitle) {
      tableBody.push([
        {
          content: group.groupTitle,
          colSpan: colCount,
          styles: {
            fillColor: [219, 234, 254], // soft brand blue-100
            textColor: [30, 64, 175], // #1E40AF
            fontStyle: 'bold',
            halign: 'left',
            fontSize: 7.5,
            cellPadding: { top: 4.5, right: 5, bottom: 4.5, left: 5 },
          },
        },
      ]);
    }

    const getRoleColor = (cIdx: number, textStr: string): [number, number, number] => {
      const role = options.columnRoles?.[cIdx];
      if (textStr === 'Pending') return [217, 119, 6]; // amber-600
      const num = parseFloat(textStr.replace(/,/g, ''));
      if (role === 'buy' && !Number.isNaN(num) && num !== 0) return [21, 128, 61]; // emerald-700
      if (role === 'sell' && !Number.isNaN(num) && num !== 0) return [225, 29, 72]; // rose-600
      if ((role === 'net' || role === 'pnl') && !Number.isNaN(num)) {
        if (num > 0) return [21, 128, 61];
        if (num < 0) return [225, 29, 72];
      }
      if (!role && cIdx === colCount - 1 && !Number.isNaN(num)) {
        if (num > 0) return [21, 128, 61];
        if (num < 0) return [225, 29, 72];
      }
      return [15, 23, 42];
    };

    // Detail Rows
    const subtotalIndexSet = new Set(group.subtotalRowIndices || []);
    group.rows.forEach((row, rowIdx) => {
      const isInlineSubtotal = subtotalIndexSet.has(rowIdx);
      tableBody.push(
        row.map((cell, cIdx) => {
          const textStr = String(cell ?? '');
          const role = options.columnRoles?.[cIdx];
          const isBold =
            isInlineSubtotal ||
            role === 'buy' ||
            role === 'sell' ||
            role === 'net' ||
            role === 'pnl' ||
            cIdx === colCount - 1;
          return {
            content: textStr,
            styles: {
              halign: options.columnAlignments?.[cIdx] || 'left',
              fillColor: isInlineSubtotal
                ? [239, 246, 255] // soft blue-50 for inline expiry subtotal
                : rowIdx % 2 === 0
                  ? [255, 255, 255]
                  : [248, 250, 252],
              textColor: isInlineSubtotal && cIdx === 0 ? [30, 58, 138] : getRoleColor(cIdx, textStr),
              fontStyle: isBold ? 'bold' : 'normal',
              ...(isInlineSubtotal
                ? {
                    lineWidth: { top: 0.6, bottom: 0.6 },
                    lineColor: [191, 219, 254], // blue-200
                  }
                : {}),
            },
          };
        })
      );
    });

    // Subtotal Row (Distinct background for group totals)
    if (options.includeSubtotals !== false && group.subtotalRow) {
      tableBody.push(
        group.subtotalRow.map((cell, cIdx) => {
          const textStr = String(cell ?? '');
          const textColor = cIdx === 0 ? [15, 23, 42] : getRoleColor(cIdx, textStr);
          return {
            content: textStr,
            styles: {
              halign: options.columnAlignments?.[cIdx] || 'left',
              fillColor: [226, 232, 240], // slate-200 distinct total strip
              textColor,
              fontStyle: 'bold',
              lineWidth: { top: 0.75, bottom: 0.5 },
              lineColor: [148, 163, 184],
            },
          };
        })
      );
    }

    // Financial Exposure / Summary Box Row
    if (group.summaryBoxLines && group.summaryBoxLines.length > 0) {
      group.summaryBoxLines.forEach((line, lIdx) => {
        const isLastLine = lIdx === group.summaryBoxLines!.length - 1;
        tableBody.push([
          {
            content: line,
            colSpan: colCount,
            styles: {
              fillColor: [239, 246, 255], // soft brand blue-50
              textColor: [30, 58, 138],
              fontStyle: 'bold',
              halign: 'left',
              fontSize: 6.8,
              cellPadding: { top: 3.5, right: 5, bottom: isLastLine ? 5 : 3, left: 5 },
              lineWidth: { bottom: isLastLine ? 0.75 : 0 },
              lineColor: [191, 219, 254], // blue-200
            },
          },
        ]);
      });
    }

    // Visual spacing gap between groups
    if (groupIdx < options.groups.length - 1) {
      tableBody.push([
        {
          content: '',
          colSpan: colCount,
          styles: {
            fillColor: [255, 255, 255],
            lineWidth: 0,
            cellPadding: 4,
            minCellHeight: 10,
          },
        },
      ]);
    }
  });

  // Grand Total Row
  if (options.includeTotals !== false && options.grandTotalRow) {
    tableBody.push(
      options.grandTotalRow.map((cell, cIdx) => ({
        content: String(cell ?? ''),
        styles: {
          halign: options.columnAlignments?.[cIdx] || 'left',
          fillColor: [38, 82, 200], // #2652C8 Brand Blue
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          lineWidth: { top: 1, bottom: 1 },
          lineColor: [38, 82, 200],
        },
      }))
    );
  }

  // Build explicit columnStyles if columnWidths provided
  const columnStyles: Record<number, { cellWidth: number }> = {};
  if (options.columnWidths) {
    for (const [idxStr, w] of Object.entries(options.columnWidths)) {
      columnStyles[Number(idxStr)] = { cellWidth: w };
    }
  }

  // 5. RENDER AUTOTABLE
  autoTable(doc, {
    head: [options.headers],
    body: tableBody,
    startY: currentY,
    margin: { left: margin, right: margin, bottom: 30 },
    columnStyles,
    styles: {
      font: 'helvetica',
      fontSize: orientation === 'portrait' && colCount >= 9 ? 6.8 : 7.5,
      cellPadding: orientation === 'portrait' && colCount >= 9 ? 3.5 : 4.5,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.4,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [38, 82, 200], // #2652C8 Brand Blue
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
      fontSize: orientation === 'portrait' && colCount >= 9 ? 6.8 : 7.8,
      cellPadding: orientation === 'portrait' && colCount >= 9 ? 4 : 5,
    },
    didDrawPage: (data) => {
      // Running Footer
      const totalPages = (doc.internal as any).getNumberOfPages ? (doc.internal as any).getNumberOfPages() : 1;
      const currentPage = data.pageNumber;
      const footerY = pageHeight - 16;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184); // slate-400
      doc.text(
        'Confidential — Generated by FinTrack Accounting System. For internal auditing & authorized use only.',
        margin,
        footerY
      );

      doc.text(`Page ${currentPage} of ${totalPages}`, pageWidth - margin, footerY, { align: 'right' });
    },
  });

  return doc;
}

export function downloadReportPdf(options: PdfExportOptions): void {
  const doc = generateReportPdf(options);
  const dateStr = formatDateToDDMMYY(new Date()).replace(/[/\\:]/g, '-');
  const safeTitle = options.reportTitle.trim().replace(/\s+/g, '_');
  const filename = options.filename || `FinTrack_${safeTitle}_${dateStr}.pdf`;
  doc.save(filename);
}
