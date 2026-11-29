import { randomUUID } from 'node:crypto';
import { withTransaction } from '../db/index.ts';
import type { CreateOrderInput, ListOrderQuery, OrderStatus } from '../dtos/order.dto.ts';
import { menuItemRepository } from '../repositories/menuItemRepository.ts';
import { orderRepository, type OrderLine } from '../repositories/orderRepository.ts';
import { AppError, conflict, notFound } from '../utils/AppError.ts';
import { assertOwnerOrAdmin } from '../utils/ownership.ts';
import { buildMeta } from '../utils/response.ts';
import { auditLogService } from './auditLogService.ts';
import type { AuthUser } from './tokenService.ts';

/** Kode pesanan yang mudah dibaca, mis. ORD-20261127-1A2B3C4D (sama seperti praktikum). */
function createOrderCode(): string {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `ORD-${date}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

export const orderService = {
  /**
   * Checkout (customer). Harga diambil dari MENU_ITEMS, bukan dari body.
   * INSERT ORDERS + ORDER_ITEMS + audit CREATE_ORDER dalam SATU transaksi:
   * kalau audit gagal, pesanan ikut dibatalkan.
   */
  async create(input: CreateOrderInput, user: AuthUser) {
    const ids = input.items.map((item) => item.menu_item_id);
    const menus = await menuItemRepository.findManyByIds(ids);
    const menuById = new Map(menus.map((menu) => [menu.id, menu]));

    const missing = ids.filter((id) => !menuById.has(id));
    if (missing.length > 0) {
      throw new AppError(
        404,
        'Ada menu yang tidak ditemukan',
        missing.map((id) => ({ field: 'items', message: `Menu dengan id ${id} tidak ditemukan` })),
      );
    }

    const unavailable = menus.filter((menu) => !menu.is_available);
    if (unavailable.length > 0) {
      throw new AppError(
        409,
        'Ada menu yang sedang habis',
        unavailable.map((menu) => ({ field: 'items', message: `${menu.name} sedang habis` })),
      );
    }

    const lines: OrderLine[] = input.items.map((item) => {
      const menu = menuById.get(item.menu_item_id)!;
      return {
        menu_id: menu.id,
        menu_name: menu.name,
        stall_id: menu.stall.id,
        stall_name: menu.stall.name,
        unit_price: menu.price,
        quantity: item.quantity,
        subtotal: menu.price * item.quantity,
      };
    });
    const total = lines.reduce((sum, line) => sum + line.subtotal, 0);
    const orderCode = createOrderCode();

    const id = await withTransaction(async (tx) => {
      const orderId = await orderRepository.create(
        tx,
        {
          order_code: orderCode,
          customer_id: user.id, // dari token, bukan dari body
          customer_name: input.customer_name,
          phone: input.phone,
          payment_method: input.payment_method,
          note: input.note ?? null,
          total,
        },
        lines,
      );

      // Metadata sama dengan konvensi praktikum P9.
      await auditLogService.record(tx, {
        userId: user.id,
        action: 'CREATE_ORDER',
        targetTable: 'ORDERS',
        targetId: orderId,
        metadata: {
          orderCode,
          total,
          itemCount: lines.length,
          status: 'confirmed',
          items: lines.map((line) => ({
            menuName: line.menu_name,
            quantity: line.quantity,
            subtotal: line.subtotal,
          })),
        },
      });

      return orderId;
    });

    return (await orderRepository.findById(id))!;
  },

  /** Admin melihat semua pesanan; customer hanya pesanannya sendiri. */
  async list(query: ListOrderQuery, user: AuthUser) {
    const customerId = user.role === 'admin' ? undefined : user.id;
    const { rows, total } = await orderRepository.findAll(query, customerId);
    return { rows: rows.map((row) => ({ ...row, item_count: Number(row.item_count) })), meta: buildMeta(query.page, query.limit, total) };
  },

  async getById(id: number, user: AuthUser) {
    const order = await orderRepository.findById(id);
    if (!order) throw notFound('Pesanan');
    assertOwnerOrAdmin(order.customer_id, user, 'Kamu hanya bisa melihat pesananmu sendiri');
    return order;
  },

  /**
   * Admin memproses pesanan: confirmed -> completed / cancelled.
   * UPDATE status + audit UPDATE_ORDER_STATUS { orderCode, before, after } dalam SATU transaksi.
   */
  async updateStatus(id: number, status: OrderStatus, user: AuthUser) {
    await withTransaction(async (tx) => {
      const order = await orderRepository.findById(id, tx);
      if (!order) throw notFound('Pesanan');
      if (order.status !== 'confirmed') {
        throw conflict('Status pesanan ini sudah final dan tidak dapat diubah lagi');
      }

      const changed = await orderRepository.updateStatusIfConfirmed(tx, id, status);
      if (changed === 0) {
        throw conflict('Status pesanan ini sudah final dan tidak dapat diubah lagi');
      }

      await auditLogService.record(tx, {
        userId: user.id,
        action: 'UPDATE_ORDER_STATUS',
        targetTable: 'ORDERS',
        targetId: id,
        metadata: { orderCode: order.order_code, before: order.status, after: status },
      });
    });

    return (await orderRepository.findById(id))!;
  },
};
