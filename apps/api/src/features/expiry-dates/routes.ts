import { Router } from 'express';
import { expiryDatesService } from './services';
import { requirePermission } from '../../middleware/auth';

const router = Router();

router.post('/', requirePermission('EXPIRY_DATES', 'CREATE'), async (req, res, next) => {
  try {
    const result = await expiryDatesService.create(req.body);
    res.status(201).json(result);
  } catch (err) { next(err); }
});

router.get('/', requirePermission([
  { feature: 'EXPIRY_DATES', action: 'VIEW' },
  { feature: 'TRADES', action: 'VIEW' },
  { feature: 'CLOSING_RATES', action: 'VIEW' },
]), async (req, res, next) => {
  try {
    const activeOnly = req.query.activeOnly === 'true' || req.query.active === 'true';
    const minDate = req.query.minDate as string | undefined;
    const includeDeleted = req.query.includeDeleted === 'true';

    const result = await expiryDatesService.findAll({
      ...(req.query as Record<string, any>),
      activeOnly,
      minDate,
      includeDeleted,
    });
    res.json(result);
  } catch (err) { next(err); }
});

router.get('/:id', requirePermission('EXPIRY_DATES', 'VIEW'), async (req, res, next) => {
  try {
    const result = await expiryDatesService.findOne(String(req.params.id));
    res.json(result);
  } catch (err) { next(err); }
});

router.patch('/:id', requirePermission('EXPIRY_DATES', 'EDIT'), async (req, res, next) => {
  try {
    const result = await expiryDatesService.update(String(req.params.id), req.body);
    res.json(result);
  } catch (err) { next(err); }
});

router.delete('/:id', requirePermission('EXPIRY_DATES', 'DELETE'), async (req, res, next) => {
  try {
    const result = await expiryDatesService.remove(String(req.params.id));
    res.json(result);
  } catch (err) { next(err); }
});

export default router;
