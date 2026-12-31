import { Router } from 'express';
import { currenciesService } from './services';
import { requirePermission } from '../../middleware/auth';

const router = Router();

router.post('/', requirePermission('CURRENCIES', 'CREATE'), async (req, res, next) => {
  try {
    const result = await currenciesService.create(req.body);
    res.status(201).json(result);
  } catch (err) { next(err); }
});

router.get('/', requirePermission('CURRENCIES', 'VIEW'), async (req, res, next) => {
  try {
    const result = await currenciesService.findAll(req.query as Record<string, any>);
    res.json(result);
  } catch (err) { next(err); }
});

router.get('/:id', requirePermission('CURRENCIES', 'VIEW'), async (req, res, next) => {
  try {
    const result = await currenciesService.findOne(String(req.params.id));
    res.json(result);
  } catch (err) { next(err); }
});

router.patch('/:id', requirePermission('CURRENCIES', 'EDIT'), async (req, res, next) => {
  try {
    const result = await currenciesService.update(String(req.params.id), req.body);
    res.json(result);
  } catch (err) { next(err); }
});

router.delete('/:id', requirePermission('CURRENCIES', 'DELETE'), async (req, res, next) => {
  try {
    const result = await currenciesService.remove(String(req.params.id));
    res.json(result);
  } catch (err) { next(err); }
});

export default router;
