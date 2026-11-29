import { Router } from 'express';
import { auditLogController } from '../controllers/auditLogController.ts';
import { listAuditLogQueryDto } from '../dtos/auditLog.dto.ts';
import { idParamDto } from '../dtos/common.dto.ts';
import { authenticate } from '../middlewares/auth.ts';
import { authorize } from '../middlewares/authorize.ts';
import { validate } from '../middlewares/validate.ts';

export const auditLogRouter = Router();

// SEMUA endpoint audit hanya untuk admin: tanpa token -> 401, owner/customer -> 403.
auditLogRouter.use(authenticate, authorize('admin'));

// Hanya baca. Audit ditulis oleh backend sendiri (login, logout, mutasi data),
// jadi tidak ada POST/PUT/DELETE untuk audit log (append-only).
auditLogRouter.get('/', validate(listAuditLogQueryDto, 'query'), auditLogController.list);
auditLogRouter.get('/:id', validate(idParamDto, 'params'), auditLogController.getById);
