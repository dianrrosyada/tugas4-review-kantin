import type { Request, Response } from 'express';
import type { ListAuditLogQuery } from '../dtos/auditLog.dto.ts';
import type { IdParam } from '../dtos/common.dto.ts';
import { getValidated } from '../middlewares/validate.ts';
import { auditLogService } from '../services/auditLogService.ts';

/**
 * Bentuk respons audit mengikuti soal Tugas 5:
 *   daftar -> { status, data: { items, pagination } }
 *   detail -> { status, data: { ...satu audit } }
 */
export const auditLogController = {
  async list(_req: Request, res: Response) {
    const data = await auditLogService.list(getValidated<ListAuditLogQuery>(res, 'query'));
    res.status(200).json({ status: 'success', data });
  },

  async getById(_req: Request, res: Response) {
    const { id } = getValidated<IdParam>(res, 'params');
    const data = await auditLogService.getById(id); // 404 kalau tidak ada
    res.status(200).json({ status: 'success', data });
  },
};
