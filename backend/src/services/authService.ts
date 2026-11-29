import bcrypt from 'bcryptjs';
import type { LoginInput, RegisterInput } from '../dtos/auth.dto.ts';
import { userRepository } from '../repositories/userRepository.ts';
import { conflict, unauthorized } from '../utils/AppError.ts';
import type { RequestContext } from '../utils/requestContext.ts';
import { auditLogService } from './auditLogService.ts';
import { getJwtExpiresIn, signToken, type AuthUser } from './tokenService.ts';

/** Biaya bcrypt (jumlah iterasi). Makin besar = makin lambat & makin aman. */
export const getSaltRounds = (): number => Number(process.env.BCRYPT_SALT_ROUNDS ?? 10);

/** Password SELALU lewat fungsi ini sebelum masuk database. Password asli tidak pernah disimpan. */
export const hashPassword = (plain: string): Promise<string> => bcrypt.hash(plain, getSaltRounds());

export const authService = {
  async register(input: RegisterInput) {
    if (await userRepository.findByEmail(input.email)) throw conflict('Email sudah terdaftar');

    const id = await userRepository.create({
      name: input.name,
      email: input.email,
      password_hash: await hashPassword(input.password),
      // Role ditentukan SERVER, bukan client: pendaftaran mandiri = customer.
      role: 'customer',
    });
    // findById tidak menyertakan password_hash -> aman dikirim ke client.
    return (await userRepository.findById(id))!;
  },

  /**
   * Login + audit LOGIN (best-effort). `ctx` berisi ip_address & user_agent dari HTTP request.
   * Password dan token tidak pernah masuk ke audit log.
   */
  async login(input: LoginInput, ctx: RequestContext) {
    const row = await userRepository.findAuthByEmail(input.email);

    // Pesan sengaja SAMA untuk "email tidak terdaftar" dan "password salah",
    // supaya penyerang tidak bisa menebak email mana yang terdaftar.
    // Login gagal TIDAK diaudit: soal C.1 meminta userId dari hasil autentikasi, dan pada login
    // gagal tidak ada hasil autentikasi (sama seperti praktikum P9: LOGIN dicatat setelah kredensial valid).
    if (!row) throw unauthorized('Email atau password salah');
    if (!(await bcrypt.compare(input.password, row.password_hash))) {
      throw unauthorized('Email atau password salah');
    }

    const user: AuthUser = { id: row.id, name: row.name, email: row.email, role: row.role };
    const token = signToken(user);

    // Best-effort: kalau INSERT audit gagal, fungsi ini hanya mencatat error di log; login tetap berhasil.
    await auditLogService.recordAuthEvent('LOGIN', user, ctx);

    return { token, token_type: 'Bearer' as const, expires_in: getJwtExpiresIn(), user };
  },

  /**
   * Logout. JWT bersifat stateless (token dihapus di sisi client), jadi tugas server adalah
   * mencatat audit LOGOUT. Best-effort: gagal mencatat audit tidak menggagalkan logout.
   */
  async logout(user: AuthUser, ctx: RequestContext): Promise<void> {
    await auditLogService.recordAuthEvent('LOGOUT', user, ctx);
  },
};
