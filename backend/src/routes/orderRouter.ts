import { Router } from 'express';
import { orderController } from '../controllers/orderController.ts';
import { idParamDto } from '../dtos/common.dto.ts';
import { createOrderDto, listOrderQueryDto, updateOrderStatusDto } from '../dtos/order.dto.ts';
import { authenticate } from '../middlewares/auth.ts';
import { authorize } from '../middlewares/authorize.ts';
import { validate } from '../middlewares/validate.ts';

/**
 * Tugas 5 - baseline ORDER (praktikum P8/P9).
 * Setiap mutasi menulis audit di transaksi yang sama: CREATE_ORDER dan UPDATE_ORDER_STATUS.
 */
export const orderRouter = Router();

// Customer membuat pesanan untuk dirinya sendiri (customer_id dari token).
orderRouter.post('/', authenticate, authorize('customer'), validate(createOrderDto, 'body'), orderController.create);

// Admin: semua pesanan. Customer: pesanannya sendiri.
orderRouter.get('/', authenticate, authorize('admin', 'customer'), validate(listOrderQueryDto, 'query'), orderController.list);
orderRouter.get('/:id', authenticate, authorize('admin', 'customer'), validate(idParamDto, 'params'), orderController.getById);

// Admin memproses pesanan: confirmed -> completed / cancelled.
orderRouter.patch(
  '/:id/status',
  authenticate,
  authorize('admin'),
  validate(idParamDto, 'params'),
  validate(updateOrderStatusDto, 'body'),
  orderController.updateStatus,
);
