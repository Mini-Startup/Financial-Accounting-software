import { Router, Request, Response, NextFunction } from 'express';
import { requirePermission } from '../../middleware/auth';
import { ReportsService, ensureReportPermissions } from './services';
import { GroupByDimension, TradeClassification } from './types';

const router = Router();

// Lazy auto-seed permission keys on first load
ensureReportPermissions().catch((err) => {
  console.warn('[ReportsRouter] ensureReportPermissions error:', err);
});

/**
 * GET /reports/closing-rate-freshness
 * Lightweight check comparing open positions against available closing rates (for Dashboard & alerts).
 */
router.get(
  '/closing-rate-freshness',
  requirePermission('REPORTS', 'VIEW'),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { asOfDate } = req.query;
      const result = await ReportsService.getClosingRateFreshness(
        typeof asOfDate === 'string' ? asOfDate : undefined
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /reports/net-position
 * Open positions exposure report grouped by Client, Broker, or Script.
 */
router.get(
  '/net-position',
  requirePermission('REPORTS', 'VIEW'),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { groupBy, accountId, brokerId, scriptId, asOfDate } = req.query;

      const validGroupBy: GroupByDimension =
        groupBy === 'BROKER' || groupBy === 'SCRIPT' ? (groupBy as GroupByDimension) : 'CLIENT';

      const result = await ReportsService.getNetPosition({
        groupBy: validGroupBy,
        accountId: typeof accountId === 'string' ? accountId : undefined,
        brokerId: typeof brokerId === 'string' ? brokerId : undefined,
        scriptId: typeof scriptId === 'string' ? scriptId : undefined,
        asOfDate: typeof asOfDate === 'string' ? asOfDate : undefined,
      });

      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /reports/settlement-summary
 * Executive double-entry clearing sheet with client, broker, and firm reconciliation.
 */
router.get(
  '/settlement-summary',
  requirePermission('REPORTS', 'VIEW'),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { settlementId, fromDate, toDate } = req.query;

      const result = await ReportsService.getSettlementSummary({
        settlementId: typeof settlementId === 'string' ? settlementId : undefined,
        fromDate: typeof fromDate === 'string' ? fromDate : undefined,
        toDate: typeof toDate === 'string' ? toDate : undefined,
      });

      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /reports/invoice
 * Bilateral settlement invoice (Futures Bill) grouped by client/broker and script.
 */
router.get(
  '/invoice',
  requirePermission('REPORTS', 'VIEW'),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { entityType, entityId, settlementId, fromDate, toDate } = req.query;

      const validEntityType = entityType === 'BROKER' ? 'BROKER' : 'CLIENT';

      const result = await ReportsService.getInvoice({
        entityType: validEntityType,
        entityId: typeof entityId === 'string' ? entityId : undefined,
        settlementId: typeof settlementId === 'string' ? settlementId : undefined,
        fromDate: typeof fromDate === 'string' ? fromDate : undefined,
        toDate: typeof toDate === 'string' ? toDate : undefined,
      });

      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

export default router;
