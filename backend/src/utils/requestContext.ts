import type { Request } from 'express';

/** Data dari HTTP request yang boleh dicatat di audit LOGIN/LOGOUT (Tugas 5 bagian B). */
export interface RequestContext {
  ip_address: string | null;
  user_agent: string | null;
}

/** Batas panjang user agent supaya satu header aneh tidak membuat metadata membengkak. */
const MAX_USER_AGENT = 500;

/**
 * Ambil ip_address dan user_agent dari request, BUKAN dari body.
 *
 * - ip_address: `req.ip` = alamat socket client (mis. `::1` untuk localhost). `trust proxy`
 *   sengaja tidak diaktifkan, jadi header `X-Forwarded-For` kiriman client tidak bisa memalsukan IP.
 * - user_agent: header `User-Agent` (browser, Postman, curl, dst).
 *
 * Password, token, dan cookie TIDAK pernah ikut diambil.
 */
export function getRequestContext(req: Request): RequestContext {
  const ip = req.ip ?? req.socket.remoteAddress ?? null;
  const userAgent = req.get('user-agent')?.trim();

  return {
    ip_address: ip || null,
    user_agent: userAgent ? userAgent.slice(0, MAX_USER_AGENT) : null,
  };
}
