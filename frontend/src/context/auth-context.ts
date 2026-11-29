import { createContext } from 'react';
import type { AuthUser, LoginPayload, RegisterPayload } from '../types/stall';

export type AuthStatus = 'loading' | 'authenticated' | 'guest';

export interface AuthContextValue {
  user: AuthUser | null;
  status: AuthStatus;
  login: (payload: LoginPayload) => Promise<AuthUser>;
  register: (payload: RegisterPayload) => Promise<AuthUser>;
  /** Memanggil POST /auth/logout (audit LOGOUT) lalu menghapus token di sisi client. */
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
