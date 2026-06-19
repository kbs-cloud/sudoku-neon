import { apiFetch } from './api';

export class AuthService {
  public async initCSRF(): Promise<void> {
    try {
      const res = await apiFetch('/api/csrf-init');
      if (res.ok) {
        const data = await res.json();
        if (data.csrfToken) {
          localStorage.setItem('sudoku_csrf_token', data.csrfToken);
        }
      }
    } catch (e) {
      console.error('Failed to initialize CSRF:', e);
    }
  }

  public async checkSession(): Promise<any | null> {
    try {
      const res = await apiFetch('/api/me');
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          return data.user;
        }
      }
    } catch (e) {
      console.error('Failed to check session:', e);
    }
    return null;
  }

  public async logoutUser(): Promise<void> {
    try {
      await apiFetch('/api/logout', { method: 'POST' });
      localStorage.removeItem('sudoku_session_id');
    } catch (e) {
      console.error('Failed to logout:', e);
    }
  }

  public async pollAuth(token: string): Promise<any> {
    const res = await apiFetch(`/api/auth/poll?token=${encodeURIComponent(token)}`);
    if (res.ok) {
      return res.json();
    }
    throw new Error('OAuth poll failed.');
  }
}

export const authService = new AuthService();
