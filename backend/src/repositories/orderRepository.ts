import { and, count, desc, eq, sql } from 'drizzle-orm';
import { getDb, type DbExecutor, type Tx } from '../db/index.ts';
import { orderItems, orders } from '../db/schema.ts';
import type { ListOrderQuery, OrderStatus } from '../dtos/order.dto.ts';

/** Satu baris pesanan yang sudah dihitung server (harga diambil dari MENU_ITEMS saat checkout). */
export interface OrderLine {
  menu_id: number;
  menu_name: string;
  stall_id: number;
  stall_name: string;
  unit_price: number;
  quantity: number;
  subtotal: number;
}

export interface NewOrder {
  order_code: string;
  customer_id: number;
  customer_name: string;
  phone: string;
  payment_method: string;
  note: string | null;
  total: number;
}

const headerColumns = {
  id: orders.id,
  order_code: orders.order_code,
  customer_id: orders.customer_id,
  customer_name: orders.customer_name,
  phone: orders.phone,
  payment_method: orders.payment_method,
  note: orders.note,
  total: orders.total,
  status: orders.status,
  created_at: orders.created_at,
};

const itemColumns = {
  menu_id: orderItems.menu_id,
  menu_name: orderItems.menu_name,
  stall_id: orderItems.stall_id,
  stall_name: orderItems.stall_name,
  unit_price: orderItems.unit_price,
  quantity: orderItems.quantity,
  subtotal: orderItems.subtotal,
};

export const orderRepository = {
  /** INSERT header + semua item. Wajib di dalam transaksi (bersama audit CREATE_ORDER). */
  async create(tx: Tx, order: NewOrder, lines: OrderLine[]): Promise<number> {
    const [row] = await tx
      .insert(orders)
      .output({ id: orders.id })
      .values({ ...order, status: 'confirmed' });
    const orderId = row!.id;

    for (const line of lines) {
      await tx.insert(orderItems).values({ order_id: orderId, ...line });
    }
    return orderId;
  },

  async findById(id: number, exec?: DbExecutor) {
    const db = exec ?? (await getDb());
    const [header] = await db.select(headerColumns).from(orders).where(eq(orders.id, id));
    if (!header) return undefined;

    const items = await db
      .select(itemColumns)
      .from(orderItems)
      .where(eq(orderItems.order_id, id))
      .orderBy(orderItems.id);

    return { ...header, items };
  },

  /** Admin: semua pesanan. Customer: hanya miliknya (`customerId` diisi). */
  async findAll(q: ListOrderQuery, customerId?: number) {
    const db = await getDb();
    const where = and(
      customerId !== undefined ? eq(orders.customer_id, customerId) : undefined,
      q.status ? eq(orders.status, q.status) : undefined,
    );

    const rows = await db
      .select({
        ...headerColumns,
        // Nama tabel ditulis lengkap: tanpa itu, [id] di dalam subquery akan merujuk ke ORDER_ITEMS.id.
        item_count: sql<number>`(SELECT COUNT(*) FROM [ORDER_ITEMS] AS oi WHERE oi.[order_id] = [ORDERS].[id])`,
      })
      .from(orders)
      .where(where)
      .orderBy(desc(orders.id))
      .offset((q.page - 1) * q.limit)
      .fetch(q.limit);

    const [{ total } = { total: 0 }] = await db.select({ total: count() }).from(orders).where(where);
    return { rows, total: Number(total) };
  },

  /**
   * Ubah status HANYA jika masih `confirmed` (dicek ulang di WHERE supaya dua admin yang memproses
   * bersamaan tidak sama-sama berhasil). Mengembalikan jumlah baris yang berubah (0 atau 1).
   */
  async updateStatusIfConfirmed(tx: Tx, id: number, status: OrderStatus): Promise<number> {
    const result = await tx
      .update(orders)
      .set({ status })
      .where(and(eq(orders.id, id), eq(orders.status, 'confirmed')));
    return (result as { rowsAffected?: number[] }).rowsAffected?.[0] ?? 0;
  },
};
