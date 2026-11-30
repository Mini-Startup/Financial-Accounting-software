import type { Application } from 'express';
import { authenticateUser, requireAuth } from './middleware/auth';
import accountMastersRouter from './features/account-masters/routes';
import brokeragesRouter from './features/brokerages/routes';
import currenciesRouter from './features/currencies/routes';
import exchangesRouter from './features/exchanges/routes';
import groupsRouter from './features/groups/routes';
import scriptsRouter from './features/scripts/routes';
import tradesRouter from './features/trades/routes';
import tradeFnoRouter from './features/Trade_FnO/routes';
import closingRatesRouter from './features/closing-rates/routes';
import settlementRouter from './features/settlement/routes';
import vouchersRouter from './features/vouchers/routes';
import ledgerReportRouter from './features/ledger-report/routes';
import trialBalanceRouter from './features/trial-balance/routes';
import usersRouter from './features/users/routes';
import rolesRouter from './features/roles/routes';
import reportsRouter from './features/reports/routes';
import expiryDatesRouter from './features/expiry-dates/routes';
import fileImportTemplatesRouter from './features/file-import-templates/routes';
import recycleBinRouter from './features/recycle-bin/routes';

export function registerRoutes(app: Application) {
  // Health check
  app.get('/', (_req, res) => {
    res.json({ status: 'ok', service: 'Financial Accounting API' });
  });

  // Global authentication extractor + baseline auth gate for all API routes
  app.use(authenticateUser);
  app.use(requireAuth);

  // User & Role Management (RBAC)
  app.use('/users', usersRouter);
  app.use('/roles', rolesRouter);

  // Feature routes
  app.use('/account-masters', accountMastersRouter);
  app.use('/brokerages', brokeragesRouter);
  app.use('/currencies', currenciesRouter);
  app.use('/exchanges', exchangesRouter);
  app.use('/groups', groupsRouter);
  app.use('/scripts', scriptsRouter);
  app.use('/closing-rates', closingRatesRouter);
  app.use('/settlement', settlementRouter);
  app.use('/vouchers', vouchersRouter);
  app.use('/ledger-report', ledgerReportRouter);
  app.use('/trial-balance', trialBalanceRouter);
  app.use('/expiry-dates', expiryDatesRouter);
  app.use('/file-import-templates', fileImportTemplatesRouter);
  app.use('/reports', reportsRouter);
  app.use('/recycle-bin', recycleBinRouter);
  app.use('/', tradesRouter);
  app.use('/', tradeFnoRouter);
}
