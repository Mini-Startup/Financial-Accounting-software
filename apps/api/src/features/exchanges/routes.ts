import { Router } from 'express';
import { exchangesService } from './services';
import { requirePermission } from '../../middleware/auth';

const router = Router();

router.post('/', requirePermission('EXCHANGES', 'CREATE'), async (req, res, next) => {
  try {
    const result = await exchangesService.create(req.body);
    res.status(201).json(result);
  } catch (err) { next(err); }
});

router.get('/', requirePermission('EXCHANGES', 'VIEW'), async (req, res, next) => {
  try {
    const result = await exchangesService.findAll(req.query as Record<string, any>);
    res.json(result);
  } catch (err) { next(err); }
});

router.get('/:id', requirePermission('EXCHANGES', 'VIEW'), async (req, res, next) => {
  try {
    const result = await exchangesService.findOne(String(req.params.id));
    res.json(result);
  } catch (err) { next(err); }
});

router.get('/:id/impact', requirePermission('EXCHANGES', 'VIEW'), async (req, res, next) => {
  try {
    const result = await exchangesService.getImpact(String(req.params.id));
    res.json(result);
  } catch (err) { next(err); }
});

router.patch('/:id', requirePermission('EXCHANGES', 'EDIT'), async (req, res, next) => {
  try {
    const result = await exchangesService.update(String(req.params.id), req.body);
    res.json(result);
  } catch (err) { next(err); }
});

router.delete('/:id', requirePermission('EXCHANGES', 'DELETE'), async (req, res, next) => {
  try {
    const result = await exchangesService.remove(String(req.params.id));
    res.json(result);
  } catch (err) { next(err); }
});

export default router;
