import type { Request, Response } from 'express';
import type { IdParam } from '../dtos/common.dto.ts';
import type { CreateOrderInput, ListOrderQuery, UpdateOrderStatusInput } from '../dtos/order.dto.ts';
import { getUser } from '../middlewares/auth.ts';
import { getValidated } from '../middlewares/validate.ts';
import { orderService } from '../services/orderService.ts';
import { created, ok } from '../utils/response.ts';

export const orderController = {
  async create(req: Request, res: Response) {
    const body = getValidated<CreateOrderInput>(res, 'body');
    created(res, 'Pesanan berhasil dibuat', await orderService.create(body, getUser(req)));
  },

  async list(req: Request, res: Response) {
    const { rows, meta } = await orderService.list(getValidated<ListOrderQuery>(res, 'query'), getUser(req));
    ok(res, 'Daftar pesanan berhasil diambil', rows, meta);
  },

  async getById(req: Request, res: Response) {
    const { id } = getValidated<IdParam>(res, 'params');
    ok(res, 'Detail pesanan berhasil diambil', await orderService.getById(id, getUser(req)));
  },

  async updateStatus(req: Request, res: Response) {
    const { id } = getValidated<IdParam>(res, 'params');
    const { status } = getValidated<UpdateOrderStatusInput>(res, 'body');
    ok(res, 'Status pesanan berhasil diperbarui', await orderService.updateStatus(id, status, getUser(req)));
  },
};
