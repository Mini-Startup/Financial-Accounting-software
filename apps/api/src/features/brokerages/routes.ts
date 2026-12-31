import { Router } from 'express';
import { brokeragesService } from './services';
import { requirePermission } from '../../middleware/auth';

const router = Router();

/**
 * POST /brokerages/calculate
 */
router.post('/calculate', requirePermission('BROKERAGE', 'VIEW'), async (req, res, next) => {
  try {
    const result = await brokeragesService.calculate(req.body);
    res.json(result);
  } catch (err) { next(err); }
});

/**
 * GET /brokerages/resolve
 */
router.get('/resolve', requirePermission('BROKERAGE', 'VIEW'), async (req, res, next) => {
  try {
    const { accountId, appliesTo, scriptId, direction } = req.query;
    const result = await brokeragesService.resolve(
      accountId as string,
      appliesTo as 'CLIENT' | 'BROKER',
      scriptId as string | undefined,
      direction as 'BUY' | 'SELL' | undefined,
    );
    res.json(result);
  } catch (err) { next(err); }
});

router.post('/bulk', requirePermission('BROKERAGE', 'CREATE'), async (req, res, next) => {
  try {
    const rules = Array.isArray(req.body) ? req.body : req.body.rules;
    const result = await brokeragesService.upsertBulk(rules);
    res.json(result);
  } catch (err) { next(err); }
});

router.post('/bulk-delete', requirePermission('BROKERAGE', 'DELETE'), async (req, res, next) => {
  try {
    const ids = Array.isArray(req.body) ? req.body : req.body.ids;
    const result = await brokeragesService.removeBulk(ids);
    res.json(result);
  } catch (err) { next(err); }
});

router.post('/', requirePermission('BROKERAGE', 'CREATE'), async (req, res, next) => {
  try {
    const result = await brokeragesService.create(req.body);
    res.status(201).json(result);
  } catch (err) { next(err); }
});

router.get('/', requirePermission('BROKERAGE', 'VIEW'), async (req, res, next) => {
  try {
    const { accountId, appliesTo, scriptId } = req.query;
    const result = await brokeragesService.findAll({
      ...(req.query as Record<string, any>),
      accountId: accountId as string | undefined,
      appliesTo: appliesTo as string | undefined,
      scriptId: scriptId as string | undefined,
    });
    res.json(result);
  } catch (err) { next(err); }
});

router.get('/account/:accountId', requirePermission('BROKERAGE', 'VIEW'), async (req, res, next) => {
  try {
    const { appliesTo, scriptId, direction } = req.query;
    const result = await brokeragesService.resolve(
      String(req.params.accountId),
      (appliesTo as 'CLIENT' | 'BROKER') || 'CLIENT',
      scriptId as string | undefined,
      direction as 'BUY' | 'SELL' | undefined,
    );
    res.json(result);
  } catch (err) { next(err); }
});

router.get('/:id', requirePermission('BROKERAGE', 'VIEW'), async (req, res, next) => {
  try {
    const result = await brokeragesService.findOne(String(req.params.id));
    res.json(result);
  } catch (err) { next(err); }
});

router.patch('/:id', requirePermission('BROKERAGE', 'EDIT'), async (req, res, next) => {
  try {
    const result = await brokeragesService.update(String(req.params.id), req.body);
    res.json(result);
  } catch (err) { next(err); }
});

router.delete('/:id', requirePermission('BROKERAGE', 'DELETE'), async (req, res, next) => {
  try {
    const result = await brokeragesService.remove(String(req.params.id));
    res.json(result);
  } catch (err) { next(err); }
});

export default router;
