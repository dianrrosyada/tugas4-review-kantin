import type { Request, Response } from 'express';
import type { LoginInput, RegisterInput } from '../dtos/auth.dto.ts';
import { getUser } from '../middlewares/auth.ts';
import { getValidated } from '../middlewares/validate.ts';
import { authService } from '../services/authService.ts';
import { getRequestContext } from '../utils/requestContext.ts';
import { created, ok } from '../utils/response.ts';

export const authController = {
  async register(_req: Request, res: Response) {
    const user = await authService.register(getValidated<RegisterInput>(res, 'body'));
    created(res, 'Registrasi berhasil', { user });
  },

  async login(req: Request, res: Response) {
    const result = await authService.login(getValidated<LoginInput>(res, 'body'), getRequestContext(req));
    ok(res, 'Login berhasil', result);
  },

  /** POST /auth/logout: user dari token, ip_address & user_agent dari request. */
  async logout(req: Request, res: Response) {
    await authService.logout(getUser(req), getRequestContext(req));
    ok(res, 'Logout berhasil. Hapus token di sisi client.');
  },

  /** Identitas diambil dari token (tanpa query database). */
  async me(req: Request, res: Response) {
    ok(res, 'Data user dari token', getUser(req));
  },
};
