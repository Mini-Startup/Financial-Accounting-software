import { Router } from 'express';
import { tradeImportService } from './services';
import { requirePermission } from '../../middleware/auth';
import fs from 'fs';
import path from 'path';

const router = Router();

router.post('/trade-import/preview', requirePermission('TRADES', 'IMPORT'), async (req, res, next) => {
  try {
    if (!req.body || !req.body.rows) {
      res.status(400).json({ statusCode: 400, message: 'Rows are required in body' });
      return;
    }
    const result = await tradeImportService.previewRows(req.body.rows);
    res.json(result);
  } catch (err) { next(err); }
});

router.post('/trade-import/confirm', requirePermission('TRADES', 'IMPORT'), async (req, res, next) => {
  try {
    if (!req.body || !req.body.rows) {
      res.status(400).json({ statusCode: 400, message: 'Rows are required in body' });
      return;
    }
    const result = await tradeImportService.confirmImport(
      req.body.rows,
      req.body.brokerId,
      req.body.exchangeId
    );
    res.json(result);
  } catch (err) { next(err); }
});

router.post('/trade-import/save-debug-sample', requirePermission('TRADES', 'IMPORT'), async (req, res, next) => {
  try {
    const { fileName, csvContent } = req.body || {};
    if (!csvContent) {
      res.status(400).json({ error: 'csvContent is required' });
      return;
    }

    const dir = path.join(process.cwd(), 'debug_samples');
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const safeFileName = path.basename(String(fileName || 'debug')).replace(/[^a-zA-Z0-9._-]/g, '_');
    const targetFile = path.join(dir, `sample_${Date.now()}_${safeFileName}.csv`);
    fs.writeFileSync(targetFile, csvContent, 'utf8');

    console.log(`[DEBUG SAMPLE CSV SAVED] => ${targetFile}`);
    res.json({ success: true, filePath: targetFile });
  } catch (err) {
    next(err);
  }
});

export default router;
