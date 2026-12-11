import { Router } from 'express';
import { allowRoles, requireAuth, requireSuperAdmin } from '../middleware/authorization.js';

const router = Router();

router.get('/', requireAuth, (request, response) => {
  response.json({ role: request.auth.role });
});

router.get('/admin', requireAuth, allowRoles('admin'), (request, response) => {
  response.json({ adminRole: request.auth.adminRole });
});

router.get('/admin/super-admin', requireAuth, allowRoles('admin'), requireSuperAdmin, (_request, response) => {
  response.json({ access: 'super-admin' });
});

export default router;
