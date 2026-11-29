import { z } from 'zod';
import { optionalText, paginationDto, requiredError, strictBody } from './common.dto.ts';

/**
 * Tugas 5 - baseline ORDER (mengikuti alur praktikum P8/P9: customer checkout, admin memproses status).
 * Harga, subtotal, dan total TIDAK pernah diterima dari client; semuanya dihitung server.
 */

export const MAX_ORDER_ITEMS = 20;
export const MAX_ITEM_QUANTITY = 20;
export const PAYMENT_METHODS = ['cash', 'qris', 'transfer'] as const;
export const ORDER_STATUSES = ['confirmed', 'completed', 'cancelled'] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export type OrderStatus = (typeof ORDER_STATUSES)[number];

const orderItemDto = z.strictObject(
  {
    menu_item_id: z
      .number({ error: requiredError('menu_item_id', 'angka') })
      .int('menu_item_id harus bilangan bulat')
      .positive('menu_item_id harus lebih dari 0'),
    quantity: z
      .number({ error: requiredError('quantity', 'angka') })
      .int('quantity harus bilangan bulat')
      .min(1, 'quantity minimal 1')
      .max(MAX_ITEM_QUANTITY, `quantity maksimal ${MAX_ITEM_QUANTITY}`),
  },
  {
    error: (issue) =>
      issue.code === 'unrecognized_keys' ? 'item hanya boleh berisi menu_item_id dan quantity' : undefined,
  },
);

/** POST /orders (customer). */
export const createOrderDto = strictBody({
  customer_name: z
    .string({ error: requiredError('customer_name') })
    .trim()
    .min(2, 'customer_name minimal 2 karakter')
    .max(80, 'customer_name maksimal 80 karakter'),
  phone: z
    .string({ error: requiredError('phone') })
    .trim()
    .regex(/^[0-9+\-\s]+$/, 'phone hanya boleh berisi angka, spasi, + atau -')
    .transform((value) => value.replace(/\D/g, ''))
    .refine((digits) => digits.length >= 9 && digits.length <= 15, 'phone harus 9 sampai 15 digit'),
  payment_method: z.enum(PAYMENT_METHODS, { error: 'payment_method harus cash, qris, atau transfer' }),
  note: optionalText('note', 200),
  items: z
    .array(orderItemDto, { error: 'items harus berupa array' })
    .min(1, 'items minimal berisi satu menu')
    .max(MAX_ORDER_ITEMS, `items maksimal ${MAX_ORDER_ITEMS} jenis menu`)
    .superRefine((items, ctx) => {
      const seen = new Set<number>();
      items.forEach((item, index) => {
        if (seen.has(item.menu_item_id)) {
          ctx.addIssue({
            code: 'custom',
            path: [index, 'menu_item_id'],
            message: 'menu yang sama tidak boleh dikirim dua kali',
          });
        }
        seen.add(item.menu_item_id);
      });
    }),
});

/** PATCH /orders/:id/status (admin): confirmed -> completed / cancelled. */
export const updateOrderStatusDto = strictBody({
  status: z.enum(['completed', 'cancelled'], { error: 'status harus completed atau cancelled' }),
});

/** GET /orders: page, limit, status. */
export const listOrderQueryDto = paginationDto.extend({
  status: z.enum(ORDER_STATUSES, { error: 'status harus confirmed, completed, atau cancelled' }).optional(),
});

export type CreateOrderInput = z.infer<typeof createOrderDto>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusDto>;
export type ListOrderQuery = z.infer<typeof listOrderQueryDto>;
