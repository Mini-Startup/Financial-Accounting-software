import ExcelJS from 'exceljs';
import type { NetPositionGroup, NetPositionItem, GroupByDimension } from '@/components/reports/types';
import { downloadReportPdf, type PdfExportGroup, type PdfExportKpi } from '@/lib/pdf/reportPdfGenerator';
import { formatExportFilename } from '@/components/reports/ReportExportUtils';

function parseExpiryTimestamp(expiryStr?: string | null): number {
  if (!expiryStr) return 0;
  const cleaned = expiryStr.trim().split(' ')[0];
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) {
    return new Date(cleaned).getTime() || 0;
  }
  const ddmmyy = cleaned.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (ddmmyy) {
    let y = parseInt(ddmmyy[3], 10);
    if (y < 100) y += 2000;
    const m = parseInt(ddmmyy[2], 10) - 1;
    const d = parseInt(ddmmyy[1], 10);
    return new Date(Date.UTC(y, m, d)).getTime() || 0;
  }
  const t = new Date(cleaned).getTime();
  return Number.isNaN(t) ? 0 : t;
}

export interface ExpirySubtotalGroup {
  expiryLabel: string;
  positions: NetPositionItem[];
  totals: {
    buyQty: number;
    buyUnits: number;
    buyAvgRate: number;
    sellQty: number;
    sellUnits: number;
    sellAvgRate: number;
    netQty: number;
    netUnits: number;
    netAvgRate: number;
    closingRate: number | null;
    marketValue: number;
    unrealizedPnL: number;
    marketLot: number;
  };
}

export function groupPositionsByExpiry(positions: NetPositionItem[]): ExpirySubtotalGroup[] {
  const buckets: ExpirySubtotalGroup[] = [];
  for (const pos of positions) {
    const label = pos.expiryFormatted || '—';
    const last = buckets[buckets.length - 1];
    if (!last || last.expiryLabel !== label) {
      buckets.push({
        expiryLabel: label,
        positions: [pos],
        totals: {
          buyQty: 0,
          buyUnits: 0,
          buyAvgRate: 0,
          sellQty: 0,
          sellUnits: 0,
          sellAvgRate: 0,
          netQty: 0,
          netUnits: 0,
          netAvgRate: 0,
          closingRate: null,
          marketValue: 0,
          unrealizedPnL: 0,
          marketLot: 1,
        },
      });
    } else {
      last.positions.push(pos);
    }
  }

  for (const bucket of buckets) {
    let buyQty = 0;
    let buyUnits = 0;
    let buyValue = 0;
    let sellQty = 0;
    let sellUnits = 0;
    let sellValue = 0;
    let netQty = 0;
    let marketValue = 0;
    let unrealizedPnL = 0;
    const distinctRates = new Set<number>();
    let hasMissingRate = false;

    for (const p of bucket.positions) {
      const lot = p.marketLot && p.marketLot > 0 ? p.marketLot : 1;
      const bUnits = p.buyQty * lot;
      const sUnits = p.sellQty * lot;
      buyQty += p.buyQty;
      buyUnits += bUnits;
      buyValue += bUnits * (p.buyAvgRate || 0);
      sellQty += p.sellQty;
      sellUnits += sUnits;
      sellValue += sUnits * (p.sellAvgRate || 0);
      netQty += p.netQty;
      marketValue += p.marketValue || 0;
      unrealizedPnL += p.unrealizedPnL || 0;
      if (p.closingRate !== null && p.closingRate !== undefined) {
        distinctRates.add(p.closingRate);
      } else {
        hasMissingRate = true;
      }
    }

    const firstLot = bucket.positions[0]?.marketLot && bucket.positions[0].marketLot > 0
      ? bucket.positions[0].marketLot
      : 1;
    const buyAvgRate = buyUnits > 0 ? buyValue / buyUnits : 0;
    const sellAvgRate = sellUnits > 0 ? sellValue / sellUnits : 0;
    const netUnits = netQty * firstLot;
    const absNetUnits = Math.abs(netUnits);
    let netAvgRate = 0;
    if (netQty > 0 && absNetUnits > 0) {
      const netCost = buyValue - sellValue;
      netAvgRate = netCost > 0 ? netCost / absNetUnits : buyAvgRate;
    } else if (netQty < 0 && absNetUnits > 0) {
      const netCost = sellValue - buyValue;
      netAvgRate = netCost > 0 ? netCost / absNetUnits : sellAvgRate;
    }

    bucket.totals = {
      buyQty: Number(buyQty.toFixed(2)),
      buyUnits: Number(buyUnits.toFixed(2)),
      buyAvgRate: Number(buyAvgRate.toFixed(4)),
      sellQty: Number(sellQty.toFixed(2)),
      sellUnits: Number(sellUnits.toFixed(2)),
      sellAvgRate: Number(sellAvgRate.toFixed(4)),
      netQty: Number(netQty.toFixed(2)),
      netUnits: Number(netUnits.toFixed(2)),
      netAvgRate: Number(netAvgRate.toFixed(4)),
      closingRate: !hasMissingRate && distinctRates.size === 1 ? Array.from(distinctRates)[0] : null,
      marketValue: Number(marketValue.toFixed(2)),
      unrealizedPnL: Number(unrealizedPnL.toFixed(2)),
      marketLot: firstLot,
    };
  }

  return buckets;
}

export function sortOpenPositionGroups(
  groups: NetPositionGroup[],
  groupBy: GroupByDimension
): NetPositionGroup[] {
  return [...groups]
    .sort((a, b) =>
      (a.name || a.code || '').localeCompare(b.name || b.code || '', undefined, {
        sensitivity: 'base',
        numeric: true,
      })
    )
    .map((g) => ({
      ...g,
      positions: [...g.positions].sort((a, b) => {
        if (groupBy === 'SCRIPT') {
          return (
            parseExpiryTimestamp(b.expiry || b.expiryFormatted) -
            parseExpiryTimestamp(a.expiry || a.expiryFormatted)
          );
        }
        const primaryA = a.scriptFullName || a.scriptShortName || a.securityName || '';
        const primaryB = b.scriptFullName || b.scriptShortName || b.securityName || '';
        const cmp = primaryA.localeCompare(primaryB, undefined, {
          sensitivity: 'base',
          numeric: true,
        });
        if (cmp !== 0) return cmp;
        return parseExpiryTimestamp(b.expiry || b.expiryFormatted) - parseExpiryTimestamp(a.expiry || a.expiryFormatted);
      }),
    }));
}

export function formatQtyWithUnits(qty: number, marketLot: number): string {
  const lot = marketLot > 0 ? marketLot : 1;
  const units = qty * lot;
  return `${qty.toLocaleString('en-IN')} (${units.toLocaleString('en-IN')})`;
}

export function getOpenPositionHeaders(groupBy: GroupByDimension): string[] {
  const firstCol = groupBy === 'SCRIPT' ? 'Client / Broker' : 'Script Name';
  return [
    firstCol,
    'Expiry',
    'Buy Qty',
    'Buy Avg',
    'Sell Qty',
    'Sell Avg',
    'Net Qty',
    'Net Rate',
    'Cl. Rate',
    'Profit / Loss',
  ];
}

export function downloadOpenPositionPdf(params: {
  groups: NetPositionGroup[];
  groupBy: GroupByDimension;
  asOfDate: string;
  expiry?: string;
  grandTotals?: {
    totalBuyQty?: number;
    totalSellQty?: number;
    netQty: number;
    totalMarketValue: number;
    totalUnrealizedPnL: number;
  };
}) {
  const sortedGroups = sortOpenPositionGroups(params.groups, params.groupBy);
  const headers = getOpenPositionHeaders(params.groupBy);

  const pdfGroups: PdfExportGroup[] = sortedGroups.map((g) => {
    const fs = g.financialSummary;
    const netQ = g.totals.netQty ?? 0;
    const posExpo = fs?.positiveExposure ?? g.positions.filter((p) => p.netQty > 0).reduce((s, p) => s + p.marketValue, 0);
    const negExpo = fs?.negativeExposure ?? g.positions.filter((p) => p.netQty < 0).reduce((s, p) => s + p.marketValue, 0);
    const exposure = fs?.exposure ?? (posExpo + negExpo);
    const groupTotal = fs?.totalMtm ?? g.totals.unrealizedPnL ?? 0;
    const accBalance = fs?.accountBalance ?? 0;
    const outstanding = fs?.outstanding ?? (params.groupBy === 'SCRIPT' ? groupTotal : accBalance + groupTotal);

    const rows: (string | number)[][] = [];
    const subtotalRowIndices: number[] = [];

    const pushPosRow = (p: NetPositionItem) => {
      const lot = p.marketLot && p.marketLot > 0 ? p.marketLot : 1;
      const firstCell =
        params.groupBy === 'SCRIPT'
          ? `${p.clientName || p.clientCode || '-'}`
          : `${p.scriptFullName || p.scriptShortName || p.securityName}`;
      rows.push([
        firstCell,
        p.expiryFormatted || '-',
        formatQtyWithUnits(p.buyQty, lot),
        p.buyAvgRate > 0 ? p.buyAvgRate.toFixed(2) : '-',
        formatQtyWithUnits(p.sellQty, lot),
        p.sellAvgRate > 0 ? p.sellAvgRate.toFixed(2) : '-',
        formatQtyWithUnits(p.netQty, lot),
        p.netAvgRate > 0 ? p.netAvgRate.toFixed(2) : '-',
        p.closingRate !== null ? p.closingRate.toFixed(2) : 'Pending',
        p.unrealizedPnL.toFixed(2),
      ]);
    };

    if (params.groupBy === 'SCRIPT') {
      const expiryGroups = groupPositionsByExpiry(g.positions);
      for (const eg of expiryGroups) {
        eg.positions.forEach(pushPosRow);
        const t = eg.totals;
        subtotalRowIndices.push(rows.length);
        rows.push([
          `Total (${eg.expiryLabel})`,
          eg.expiryLabel,
          `${t.buyQty.toLocaleString('en-IN')} (${t.buyUnits.toLocaleString('en-IN')})`,
          t.buyAvgRate > 0 ? t.buyAvgRate.toFixed(2) : '-',
          `${t.sellQty.toLocaleString('en-IN')} (${t.sellUnits.toLocaleString('en-IN')})`,
          t.sellAvgRate > 0 ? t.sellAvgRate.toFixed(2) : '-',
          `${t.netQty.toLocaleString('en-IN')} (${t.netUnits.toLocaleString('en-IN')})`,
          t.netAvgRate > 0 ? t.netAvgRate.toFixed(2) : '-',
          t.closingRate !== null ? t.closingRate.toFixed(2) : '-',
          t.unrealizedPnL.toFixed(2),
        ]);
      }
    } else {
      g.positions.forEach(pushPosRow);
    }

    const summaryLine =
      params.groupBy === 'SCRIPT'
        ? `Exposure: ${exposure.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}    |    +Expo: ${posExpo.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}    |    -Expo: ${negExpo.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}    |    NetQ: ${netQ.toLocaleString('en-IN')}    |    Total: ${groupTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : `Exposure: ${exposure.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}    |    +Expo: ${posExpo.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}    |    -Expo: ${negExpo.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}    |    NetQ: ${netQ.toLocaleString('en-IN')}    |    Total: ${groupTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}    |    A/c Balance: ${accBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}    |    Outstanding: ${outstanding.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    return {
      groupTitle: `${params.groupBy}: ${g.name || g.code}`,
      rows,
      subtotalRowIndices,
      subtotalRow: [
        `Total (${g.code || g.name})`,
        '-',
        g.totals.buyQty.toLocaleString('en-IN'),
        '-',
        g.totals.sellQty.toLocaleString('en-IN'),
        '-',
        netQ.toLocaleString('en-IN'),
        '-',
        '-',
        groupTotal.toFixed(2),
      ],
      summaryBoxLines: [summaryLine],
    };
  });

  const gtBuy = sortedGroups.reduce((s, g) => s + (g.totals.buyQty || 0), 0);
  const gtSell = sortedGroups.reduce((s, g) => s + (g.totals.sellQty || 0), 0);
  const gtNet = params.grandTotals?.netQty ?? sortedGroups.reduce((s, g) => s + (g.totals.netQty || 0), 0);
  const gtM2M = params.grandTotals?.totalUnrealizedPnL ?? sortedGroups.reduce((s, g) => s + (g.totals.unrealizedPnL || 0), 0);
  const gtExpo = sortedGroups.reduce((s, g) => s + (g.financialSummary?.exposure ?? g.totals.marketValue ?? 0), 0);

  const grandTotalRow = [
    'GRAND TOTAL',
    '-',
    gtBuy.toLocaleString('en-IN'),
    '-',
    gtSell.toLocaleString('en-IN'),
    '-',
    gtNet.toLocaleString('en-IN'),
    '-',
    '-',
    gtM2M.toFixed(2),
  ];

  const kpis: PdfExportKpi[] = [
    { label: `${params.groupBy} Groups`, value: String(sortedGroups.length) },
    { label: 'Total Exposure', value: gtExpo.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) },
    { label: 'Net Qty', value: gtNet.toLocaleString('en-IN') },
    {
      label: 'Grand Total P/L',
      value: gtM2M.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      color: gtM2M > 0 ? 'green' : gtM2M < 0 ? 'red' : 'default',
    },
  ];

  // Portrait A4 usable width = 595.28 - 56 = 539.28pt
  const portraitWidths: Record<number, number> = {
    0: 105, // Script Name / Client
    1: 42,  // Expiry
    2: 52,  // Buy Qty
    3: 42,  // Buy Avg
    4: 52,  // Sell Qty
    5: 42,  // Sell Avg
    6: 54,  // Net Qty
    7: 44,  // Net Rate
    8: 46,  // Closing Rate
    9: 60,  // Profit / Loss
  };

  downloadReportPdf({
    reportTitle: 'Open Position Report (Net Position)',
    reportSubtitle: `Grouped by ${params.groupBy} • ${params.groupBy === 'SCRIPT' ? 'Sorted Descending by Expiry with Expiry Subtotals' : 'Sorted Ascending by Name & Descending by Expiry'}${params.expiry ? ` • Expiry: ${params.expiry}` : ''}`,
    periodLabel: 'As of Date',
    asOfDate: params.asOfDate,
    kpis,
    headers,
    groups: pdfGroups,
    grandTotalRow,
    orientation: 'portrait',
    columnWidths: portraitWidths,
    columnRoles: ['text', 'text', 'buy', 'text', 'sell', 'text', 'net', 'text', 'text', 'pnl'],
    columnAlignments: ['left', 'center', 'right', 'right', 'right', 'right', 'right', 'right', 'right', 'right'],
    filename: `Open_Position_${params.groupBy}_${params.expiry ? `${params.expiry}_` : ''}${params.asOfDate || 'live'}.pdf`,
  });
}

export async function downloadOpenPositionCsv(params: {
  groups: NetPositionGroup[];
  groupBy: GroupByDimension;
  asOfDate: string;
  expiry?: string;
}) {
  const sortedGroups = sortOpenPositionGroups(params.groups, params.groupBy);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'BizzMate Financial Systems';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Open Positions', {
    views: [{ state: 'frozen', ySplit: 4 }],
  });

  const firstColLabel = params.groupBy === 'SCRIPT' ? 'Client / Broker Name' : 'Script Name';
  const headers = [
    firstColLabel,
    'Expiry Date',
    'Buy Qty (Lot / Units)',
    'Buy Average',
    'Sell Qty (Lot / Units)',
    'Sell Average',
    'Net Qty (Lot / Units)',
    'Net Rate',
    'Closing Rate',
    'Profit / Loss',
  ];

  // Title Banner (Row 1)
  sheet.mergeCells('A1:J1');
  const titleCell = sheet.getCell('A1');
  titleCell.value = `BIZZMATE FINANCIAL SYSTEMS — OPEN POSITION REPORT (${params.groupBy})`;
  titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2652C8' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(1).height = 26;

  // Subtitle / Meta Banner (Row 2)
  sheet.mergeCells('A2:J2');
  const metaCell = sheet.getCell('A2');
  metaCell.value = `As of Date: ${params.asOfDate || 'Live'}   •   ${params.groupBy === 'SCRIPT' ? 'Grouped by SCRIPT • Sorted Descending by Expiry with Expiry Subtotals' : `Grouped by ${params.groupBy} (Ascending) & Expiry (Descending)`}${params.expiry ? `   •   Expiry: ${params.expiry}` : ''}`;
  metaCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF1E40AF' } };
  metaCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
  metaCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(2).height = 20;

  sheet.addRow([]);

  // Table Headers (Row 4)
  const headerRow = sheet.addRow(headers);
  headerRow.height = 24;
  headerRow.eachCell((cell, colNum) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2652C8' } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: colNum === 1 ? 'left' : colNum === 2 ? 'center' : 'right',
    };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF1E40AF' } },
      bottom: { style: 'medium', color: { argb: 'FF1E40AF' } },
      left: { style: 'thin', color: { argb: 'FF3B82F6' } },
      right: { style: 'thin', color: { argb: 'FF3B82F6' } },
    };
  });

  const thinBorder = {
    top: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
    bottom: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
    left: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
    right: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
  };

  let gtBuy = 0;
  let gtSell = 0;
  let gtNet = 0;
  let gtM2M = 0;

  for (const g of sortedGroups) {
    const groupLabel = `${g.name || g.code}`;

    // Group Banner Row (Merged A..J)
    const grpRow = sheet.addRow([`${params.groupBy}: ${groupLabel}`]);
    sheet.mergeCells(grpRow.number, 1, grpRow.number, 10);
    grpRow.height = 21;
    const grpCell = grpRow.getCell(1);
    grpCell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FF1E40AF' } };
    grpCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };
    grpCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    grpCell.border = thinBorder;

    const renderExcelPosRow = (p: NetPositionItem, idx: number) => {
      const lot = p.marketLot && p.marketLot > 0 ? p.marketLot : 1;
      const firstCell =
        params.groupBy === 'SCRIPT'
          ? `${p.clientName || p.clientCode || '-'}`
          : `${p.scriptFullName || p.scriptShortName || p.securityName}`;

      const row = sheet.addRow([
        firstCell,
        p.expiryFormatted || '',
        formatQtyWithUnits(p.buyQty, lot),
        p.buyAvgRate > 0 ? Number(p.buyAvgRate.toFixed(2)) : '-',
        formatQtyWithUnits(p.sellQty, lot),
        p.sellAvgRate > 0 ? Number(p.sellAvgRate.toFixed(2)) : '-',
        formatQtyWithUnits(p.netQty, lot),
        p.netAvgRate > 0 ? Number(p.netAvgRate.toFixed(2)) : '-',
        p.closingRate !== null ? Number(p.closingRate.toFixed(2)) : 'Pending',
        Number(p.unrealizedPnL.toFixed(2)),
      ]);
      row.height = 19;
      const zebraBg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';

      row.eachCell((cell, colNum) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebraBg } };
        cell.border = thinBorder;
        cell.alignment = {
          vertical: 'middle',
          horizontal: colNum === 1 ? 'left' : colNum === 2 ? 'center' : 'right',
        };

        let colorArgb = 'FF0F172A';
        let bold = false;
        if (colNum === 3 && p.buyQty > 0) {
          colorArgb = 'FF15803D';
          bold = true;
        } else if (colNum === 5 && p.sellQty > 0) {
          colorArgb = 'FFE11D48';
          bold = true;
        } else if (colNum === 7) {
          colorArgb = p.netQty > 0 ? 'FF15803D' : p.netQty < 0 ? 'FFE11D48' : 'FF475569';
          bold = true;
        } else if (colNum === 9 && p.closingRate === null) {
          colorArgb = 'FFD97706';
          bold = true;
        } else if (colNum === 10) {
          colorArgb = p.unrealizedPnL > 0 ? 'FF15803D' : p.unrealizedPnL < 0 ? 'FFE11D48' : 'FF0F172A';
          bold = true;
        }
        cell.font = { name: 'Calibri', size: 10, bold, color: { argb: colorArgb } };
        if (typeof cell.value === 'number') {
          cell.numFmt = '#,##0.00';
        }
      });
    };

    if (params.groupBy === 'SCRIPT') {
      const expiryGroups = groupPositionsByExpiry(g.positions);
      let rowCounter = 0;
      for (const eg of expiryGroups) {
        for (const p of eg.positions) {
          renderExcelPosRow(p, rowCounter++);
        }
        const t = eg.totals;
        const expSubRow = sheet.addRow([
          `Total (${eg.expiryLabel})`,
          eg.expiryLabel,
          `${t.buyQty.toLocaleString('en-IN')} (${t.buyUnits.toLocaleString('en-IN')})`,
          t.buyAvgRate > 0 ? Number(t.buyAvgRate.toFixed(2)) : '-',
          `${t.sellQty.toLocaleString('en-IN')} (${t.sellUnits.toLocaleString('en-IN')})`,
          t.sellAvgRate > 0 ? Number(t.sellAvgRate.toFixed(2)) : '-',
          `${t.netQty.toLocaleString('en-IN')} (${t.netUnits.toLocaleString('en-IN')})`,
          t.netAvgRate > 0 ? Number(t.netAvgRate.toFixed(2)) : '-',
          t.closingRate !== null ? Number(t.closingRate.toFixed(2)) : '-',
          Number(t.unrealizedPnL.toFixed(2)),
        ]);
        expSubRow.height = 19;
        expSubRow.eachCell((cell, colNum) => {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFBFDBFE' } },
            bottom: { style: 'thin', color: { argb: 'FFBFDBFE' } },
            left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          };
          cell.alignment = {
            vertical: 'middle',
            horizontal: colNum === 1 ? 'left' : colNum === 2 ? 'center' : 'right',
          };
          let colorArgb = colNum === 1 ? 'FF1E3A8A' : 'FF0F172A';
          if (colNum === 3 && t.buyQty > 0) colorArgb = 'FF15803D';
          else if (colNum === 5 && t.sellQty > 0) colorArgb = 'FFE11D48';
          else if (colNum === 7) colorArgb = t.netQty > 0 ? 'FF15803D' : t.netQty < 0 ? 'FFE11D48' : 'FF0F172A';
          else if (colNum === 10) colorArgb = t.unrealizedPnL > 0 ? 'FF15803D' : t.unrealizedPnL < 0 ? 'FFE11D48' : 'FF0F172A';
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: colorArgb } };
          if (typeof cell.value === 'number') {
            cell.numFmt = '#,##0.00';
          }
        });
      }
    } else {
      g.positions.forEach((p, idx) => renderExcelPosRow(p, idx));
    }

    const fs = g.financialSummary;
    const netQ = g.totals.netQty ?? 0;
    const posExpo = fs?.positiveExposure ?? g.positions.filter((p) => p.netQty > 0).reduce((s, p) => s + p.marketValue, 0);
    const negExpo = fs?.negativeExposure ?? g.positions.filter((p) => p.netQty < 0).reduce((s, p) => s + p.marketValue, 0);
    const exposure = fs?.exposure ?? (posExpo + negExpo);
    const groupTotal = fs?.totalMtm ?? g.totals.unrealizedPnL ?? 0;
    const accBalance = fs?.accountBalance ?? 0;
    const outstanding = fs?.outstanding ?? (params.groupBy === 'SCRIPT' ? groupTotal : accBalance + groupTotal);

    gtBuy += g.totals.buyQty || 0;
    gtSell += g.totals.sellQty || 0;
    gtNet += netQ;
    gtM2M += groupTotal;

    const subRow = sheet.addRow([
      `Total (${g.code || groupLabel})`,
      '-',
      g.totals.buyQty,
      '-',
      g.totals.sellQty,
      '-',
      netQ,
      '-',
      '-',
      Number(groupTotal.toFixed(2)),
    ]);
    subRow.height = 20;
    subRow.eachCell((cell, colNum) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF94A3B8' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal: colNum === 1 ? 'left' : colNum === 2 ? 'center' : 'right',
      };
      let colorArgb = 'FF0F172A';
      if (colNum === 3 && g.totals.buyQty > 0) colorArgb = 'FF15803D';
      else if (colNum === 5 && g.totals.sellQty > 0) colorArgb = 'FFE11D48';
      else if (colNum === 7) colorArgb = netQ > 0 ? 'FF15803D' : netQ < 0 ? 'FFE11D48' : 'FF0F172A';
      else if (colNum === 10) colorArgb = groupTotal > 0 ? 'FF15803D' : groupTotal < 0 ? 'FFE11D48' : 'FF0F172A';
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: colorArgb } };
      if (colNum === 10) cell.numFmt = '#,##0.00';
      if (colNum === 3 || colNum === 5 || colNum === 7) cell.numFmt = '#,##0';
    });

    const summaryText =
      params.groupBy === 'SCRIPT'
        ? `Exposure: ${exposure.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}   |   +Expo: ${posExpo.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}   |   -Expo: ${negExpo.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}   |   NetQ: ${netQ}   |   Total: ${groupTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : `Exposure: ${exposure.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}   |   +Expo: ${posExpo.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}   |   -Expo: ${negExpo.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}   |   NetQ: ${netQ}   |   Total: ${groupTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}   |   A/c Balance: ${accBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}   |   Outstanding: ${outstanding.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const sumRow = sheet.addRow([summaryText]);
    sheet.mergeCells(sumRow.number, 1, sumRow.number, 10);
    sumRow.height = 19;
    const sumCell = sumRow.getCell(1);
    sumCell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF1E3A8A' } };
    sumCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
    sumCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    sumCell.border = {
      bottom: { style: 'thin', color: { argb: 'FFBFDBFE' } },
      left: { style: 'thin', color: { argb: 'FFBFDBFE' } },
      right: { style: 'thin', color: { argb: 'FFBFDBFE' } },
    };

    const gapRow = sheet.addRow([]);
    gapRow.height = 10;
  }

  const gtRow = sheet.addRow([
    'GRAND TOTAL',
    '-',
    gtBuy,
    '-',
    gtSell,
    '-',
    gtNet,
    '-',
    '-',
    Number(gtM2M.toFixed(2)),
  ]);
  gtRow.height = 24;
  gtRow.eachCell((cell, colNum) => {
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2652C8' } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: colNum === 1 ? 'left' : colNum === 2 ? 'center' : 'right',
    };
    if (colNum === 10) cell.numFmt = '#,##0.00';
    if (colNum === 3 || colNum === 5 || colNum === 7) cell.numFmt = '#,##0';
  });

  sheet.columns = [
    { width: 30 },
    { width: 13 },
    { width: 18 },
    { width: 13 },
    { width: 18 },
    { width: 13 },
    { width: 19 },
    { width: 13 },
    { width: 13 },
    { width: 16 },
  ];

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const filename = formatExportFilename('Open_Position_Report', params.groupBy).replace(/\.csv$/i, '.xlsx');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
