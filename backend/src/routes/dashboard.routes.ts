import { requireRole } from '../middleware/auth.middleware';
import { Router } from 'express';
import { getDashboard, getIntelligence } from '../controllers/dashboard.controller';

const router = Router();
router.use(requireRole(['ADMIN', 'STAFF']));

router.get('/', getDashboard);
router.get('/intelligence', getIntelligence);

export default router;
