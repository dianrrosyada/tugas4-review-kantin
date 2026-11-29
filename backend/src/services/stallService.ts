import { withTransaction } from '../db/index.ts';
import type { CreateStallInput, ListStallQuery, UpdateStallInput } from '../dtos/stall.dto.ts';
import { stallRepository } from '../repositories/stallRepository.ts';
import { notFound } from '../utils/AppError.ts';
import { assertOwnerOrAdmin } from '../utils/ownership.ts';
import { buildMeta } from '../utils/response.ts';
import { auditLogService, snapshot } from './auditLogService.ts';
import type { AuthUser } from './tokenService.ts';

type StallRow = NonNullable<Awaited<ReturnType<typeof stallRepository.findById>>>;

/** Snapshot warung untuk metadata audit (before/after). Kolom hitungan (rating) tidak ikut. */
function stallSnapshot(stall: StallRow) {
  return {
    id: stall.id,
    owner_id: stall.owner_id,
    name: stall.name,
    category: stall.category,
    location: stall.location,
    description: stall.description,
  };
}

export const stallService = {
  async list(query: ListStallQuery) {
    const { rows, total } = await stallRepository.findAll(query);
    return { rows, meta: buildMeta(query.page, query.limit, total) };
  },

  async getById(id: number) {
    const stall = await stallRepository.findById(id);
    if (!stall) throw notFound('Kantin');
    return stall;
  },

  /**
   * `owner_id` TIDAK pernah datang dari body — pemilik kantin selalu user di token,
   * sehingga client tidak bisa membuat kantin atas nama orang lain.
   * Tugas 5 (bonus): INSERT + audit CREATE_STALL dalam satu transaksi.
   */
  async create(input: CreateStallInput, user: AuthUser) {
    const id = await withTransaction(async (tx) => {
      const newId = await stallRepository.create({ ...input, owner_id: user.id }, tx);
      await auditLogService.record(tx, {
        userId: user.id,
        action: 'CREATE_STALL',
        targetTable: 'STALLS',
        targetId: newId,
        metadata: snapshot.created({
          id: newId,
          owner_id: user.id,
          name: input.name,
          category: input.category ?? null,
          location: input.location ?? null,
          description: input.description ?? null,
        }),
      });
      return newId;
    });

    return (await stallRepository.findById(id))!;
  },

  async update(id: number, input: UpdateStallInput, user: AuthUser) {
    const stall = await this.getById(id); // 404 kalau tidak ada
    // Owner hanya boleh mengubah kantin MILIKNYA; admin boleh semua. Selain itu -> 403.
    assertOwnerOrAdmin(stall.owner_id, user, 'Kamu hanya bisa mengubah kantin milikmu sendiri');

    // buang key yang undefined supaya tidak menimpa kolom lain
    const data = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined));
    const before = stallSnapshot(stall);
    const after = { ...before, ...data };

    // Tugas 5 (bonus): UPDATE + audit UPDATE_STALL { before, after, changed } dalam satu transaksi.
    await withTransaction(async (tx) => {
      await stallRepository.update(id, data, tx);
      await auditLogService.record(tx, {
        userId: user.id,
        action: 'UPDATE_STALL',
        targetTable: 'STALLS',
        targetId: id,
        metadata: snapshot.updated(before, after),
      });
    });

    return (await stallRepository.findById(id))!;
  },

  /** Hanya admin (dijaga di route lewat authorize('admin')). */
  async remove(id: number, user: AuthUser) {
    const stall = await this.getById(id);

    // Tugas 5 (bonus): DELETE + audit DELETE_STALL dalam satu transaksi.
    // Menu, review, like, flag ikut terhapus (ON DELETE CASCADE).
    await withTransaction(async (tx) => {
      await stallRepository.delete(id, tx);
      await auditLogService.record(tx, {
        userId: user.id,
        action: 'DELETE_STALL',
        targetTable: 'STALLS',
        targetId: id,
        metadata: snapshot.deleted({ ...stallSnapshot(stall), review_count: stall.review_count }),
      });
    });
  },
};
