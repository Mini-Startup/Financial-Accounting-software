import { Router } from 'express';
import { FileImportTemplatesController } from './controller';
import { requirePermission } from '../../middleware/auth';

const router = Router();
const controller = new FileImportTemplatesController();

const canReadImportRules = requirePermission([
  { feature: 'FILE_IMPORT_RULES', action: 'VIEW' },
  { feature: 'TRADES', action: 'IMPORT' },
  { feature: 'CLOSING_RATES', action: 'IMPORT' },
]);

router.get('/', canReadImportRules, controller.getAll);
router.get('/code/:code', canReadImportRules, controller.getByCode);
router.get('/:id', canReadImportRules, controller.getById);
router.post('/', requirePermission('FILE_IMPORT_RULES', 'CREATE'), controller.create);
router.put('/:id', requirePermission('FILE_IMPORT_RULES', 'EDIT'), controller.update);
router.delete('/:id', requirePermission('FILE_IMPORT_RULES', 'DELETE'), controller.remove);

export default router;
