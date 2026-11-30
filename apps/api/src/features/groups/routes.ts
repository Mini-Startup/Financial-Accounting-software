import { Router } from 'express';
import { groupsService } from './services';
import { requirePermission } from '../../middleware/auth';

const router = Router();

router.get('/', requirePermission([
  { feature: 'ACCOUNT_MASTER', action: 'VIEW' },
  { feature: 'CLIENTS', action: 'VIEW' },
  { feature: 'BROKERS', action: 'VIEW' },
]), async (_req, res, next) => {
  try {
    const result = await groupsService.findAll();
    res.json(result);
  } catch (err) { next(err); }
});

export default router;
