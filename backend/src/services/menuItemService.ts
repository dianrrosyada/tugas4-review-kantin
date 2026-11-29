import { withTransaction } from '../db/index.ts';
import type { CreateMenuItemInput, ListMenuItemQuery, UpdateMenuItemInput } from '../dtos/menuItem.dto.ts';
import { menuItemRepository } from '../repositories/menuItemRepository.ts';
import { stallRepository } from '../repositories/stallRepository.ts';
import { notFound } from '../utils/AppError.ts';
import { assertOwnerOrAdmin } from '../utils/ownership.ts';
import { buildMeta } from '../utils/response.ts';
import { auditLogService, snapshot } from './auditLogService.ts';
import type { AuthUser } from './tokenService.ts';

const FORBIDDEN_MSG = 'Kamu hanya bisa mengelola menu milik kantinmu sendiri';

type MenuRow = NonNullable<Awaited<ReturnType<typeof menuItemRepository.findById>>>;

/** Snapshot menu untuk metadata audit (before/after). */
function menuSnapshot(item: MenuRow) {
  return {
    id: item.id,
    stall_id: item.stall.id,
    stall_name: item.stall.name,
    name: item.name,
    price: item.price,
    is_available: item.is_available,
  };
}

/** Pastikan kantin ada, lalu pastikan user adalah pemiliknya (atau admin). */
async function assertCanManageStall(stallId: number, user: AuthUser) {
  const stall = await stallRepository.findById(stallId);
  if (!stall) throw notFound('Kantin');
  assertOwnerOrAdmin(stall.owner_id, user, FORBIDDEN_MSG);
}

export const menuItemService = {
  async list(query: ListMenuItemQuery) {
    const { rows, total } = await menuItemRepository.findAll(query);
    return { rows, meta: buildMeta(query.page, query.limit, total) };
  },

  async getById(id: number) {
    const item = await menuItemRepository.findById(id);
    if (!item) throw notFound('Menu');
    return item;
  },

  /** INSERT menu + audit CREATE_MENU { after } dalam SATU transaksi (gagal salah satu -> keduanya batal). */
  async create(input: CreateMenuItemInput, user: AuthUser) {
    const stall = await stallRepository.findById(input.stall_id);
    if (!stall) throw notFound('Kantin');
    assertOwnerOrAdmin(stall.owner_id, user, FORBIDDEN_MSG);

    const id = await withTransaction(async (tx) => {
      const newId = await menuItemRepository.create(input, tx);
      await auditLogService.record(tx, {
        userId: user.id,
        action: 'CREATE_MENU',
        targetTable: 'MENU_ITEMS',
        targetId: newId,
        metadata: snapshot.created({
          id: newId,
          stall_id: input.stall_id,
          stall_name: stall.name,
          name: input.name,
          price: input.price,
          is_available: input.is_available,
        }),
      });
      return newId;
    });

    return this.getById(id);
  },

  /** UPDATE menu + audit UPDATE_MENU { before, after, changed } dalam satu transaksi. */
  async update(id: number, input: UpdateMenuItemInput, user: AuthUser) {
    const item = await this.getById(id);
    await assertCanManageStall(item.stall.id, user);

    const data = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined));
    const before = menuSnapshot(item);
    const after = { ...before, ...data };

    await withTransaction(async (tx) => {
      await menuItemRepository.update(id, data, tx);
      await auditLogService.record(tx, {
        userId: user.id,
        action: 'UPDATE_MENU',
        targetTable: 'MENU_ITEMS',
        targetId: id,
        metadata: snapshot.updated(before, after),
      });
    });

    return this.getById(id);
  },

  /** DELETE menu + audit DELETE_MENU { before } (salinan data yang dihapus) dalam satu transaksi. */
  async remove(id: number, user: AuthUser) {
    const item = await this.getById(id);
    await assertCanManageStall(item.stall.id, user);

    await withTransaction(async (tx) => {
      await menuItemRepository.delete(id, tx);
      await auditLogService.record(tx, {
        userId: user.id,
        action: 'DELETE_MENU',
        targetTable: 'MENU_ITEMS',
        targetId: id,
        metadata: snapshot.deleted(menuSnapshot(item)),
      });
    });
  },
};
