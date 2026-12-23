import { requireRole } from '../middleware/auth.middleware';
import { Router } from 'express';
import { getSummary } from '../controllers/summary.controller';

const router = Router();
router.use(requireRole(['ADMIN', 'STAFF']));

router.get('/', getSummary);

export default router;
