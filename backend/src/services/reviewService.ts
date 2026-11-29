import { withTransaction } from '../db/index.ts';
import type { CreateReviewInput, ListReviewQuery } from '../dtos/review.dto.ts';
import { reviewRepository } from '../repositories/reviewRepository.ts';
import { stallRepository } from '../repositories/stallRepository.ts';
import { conflict, notFound } from '../utils/AppError.ts';
import { assertOwnerOrAdmin } from '../utils/ownership.ts';
import { buildMeta } from '../utils/response.ts';
import { auditLogService, snapshot } from './auditLogService.ts';
import type { AuthUser } from './tokenService.ts';

export const reviewService = {
  async list(query: ListReviewQuery) {
    const { rows, total } = await reviewRepository.findAll(query);
    return { rows, meta: buildMeta(query.page, query.limit, total) };
  },

  async getById(id: number) {
    const review = await reviewRepository.findById(id);
    if (!review) throw notFound('Review');
    return review;
  },

  /**
   * `userId` datang dari token (diambil controller dari req.user), BUKAN dari body,
   * dan `stallId` dari path. Service tidak pernah mempercayai client soal "siapa yang menulis".
   * Tugas 5 (bonus): INSERT review + hitung ulang rating + audit CREATE_REVIEW dalam satu transaksi.
   */
  async create(stallId: number, userId: number, input: CreateReviewInput) {
    if (!(await stallRepository.findById(stallId))) throw notFound('Kantin');
    if (await reviewRepository.findByUserAndStall(userId, stallId)) {
      throw conflict('Kamu sudah mereview kantin tersebut');
    }

    const id = await withTransaction(async (tx) => {
      const newId = await reviewRepository.create(
        {
          stall_id: stallId,
          user_id: userId,
          rating: input.rating,
          comment: input.comment ?? null,
        },
        tx,
      );
      await stallRepository.recalcRating(stallId, tx); // jaga avg_rating & review_count tetap sinkron
      await auditLogService.record(tx, {
        userId,
        action: 'CREATE_REVIEW',
        targetTable: 'REVIEWS',
        targetId: newId,
        metadata: snapshot.created({
          id: newId,
          stall_id: stallId,
          user_id: userId,
          rating: input.rating,
          comment: input.comment ?? null,
        }),
      });
      return newId;
    });

    return this.getById(id);
  },

  /** Penulis review boleh menghapus review-nya sendiri; admin boleh menghapus review siapa pun. */
  async remove(id: number, user: AuthUser) {
    const review = await this.getById(id);
    assertOwnerOrAdmin(review.user.id, user, 'Kamu hanya bisa menghapus review milikmu sendiri');

    // Tugas 5 (bonus): DELETE review + hitung ulang rating + audit DELETE_REVIEW dalam satu transaksi.
    await withTransaction(async (tx) => {
      await reviewRepository.delete(id, tx);
      await stallRepository.recalcRating(review.stall_id, tx);
      await auditLogService.record(tx, {
        userId: user.id,
        action: 'DELETE_REVIEW',
        targetTable: 'REVIEWS',
        targetId: id,
        // before: salinan review yang dihapus (termasuk komentarnya) sebagai bukti bila dihapus admin
        metadata: snapshot.deleted({
          id: review.id,
          stall_id: review.stall_id,
          user_id: review.user.id,
          rating: review.rating,
          comment: review.comment,
        }),
      });
    });
  },
};
