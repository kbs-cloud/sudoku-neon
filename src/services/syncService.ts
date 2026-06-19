import { apiFetch, isOnlineMode } from './api';
import type { SudokuState } from '../game/gameState';

const LOCAL_STORAGE_KEY = 'sudoku_local_matches';

export class SyncService {
  public getLocalMatches(): SudokuState[] {
    if (typeof window === 'undefined') return [];
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    try {
      return JSON.parse(raw);
    } catch (e) {
      console.error('Failed to parse local matches:', e);
      return [];
    }
  }

  public saveLocalMatch(match: SudokuState): void {
    if (typeof window === 'undefined') return;
    const matches = this.getLocalMatches();
    const index = matches.findIndex(m => m.id === match.id);
    const updatedMatch = { ...match, updatedAt: new Date().toISOString() };
    
    if (index >= 0) {
      matches[index] = updatedMatch;
    } else {
      matches.push(updatedMatch);
    }
    
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(matches));
  }

  public deleteLocalMatch(id: string): void {
    if (typeof window === 'undefined') return;
    const matches = this.getLocalMatches().filter(m => m.id !== id);
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(matches));
  }

  // Bulk sync local matches with server
  public async syncWithServer(): Promise<{ success: boolean; matches?: SudokuState[]; error?: string }> {
    if (!isOnlineMode()) {
      return { success: false, error: 'Offline mode is active.' };
    }

    try {
      const localMatches = this.getLocalMatches();
      const res = await apiFetch('/api/sync', {
        method: 'POST',
        body: JSON.stringify({ matches: localMatches })
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        return { success: false, error: errorData.error || 'Server sync request failed.' };
      }

      const data = await res.json();
      if (data.success && Array.isArray(data.matches)) {
        // Overwrite local matches cache with server-consolidated matches
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data.matches));
        return { success: true, matches: data.matches };
      }
      return { success: false, error: 'Invalid sync response from server.' };
    } catch (e: any) {
      console.error('Failed to sync with server:', e);
      return { success: false, error: e.message || 'Network connection failed.' };
    }
  }

  // Post stats to server if online
  public async reportStats(won: boolean, difficulty: string, timeSpent: number): Promise<void> {
    if (!isOnlineMode()) return;
    try {
      await apiFetch('/api/stats', {
        method: 'POST',
        body: JSON.stringify({ won, difficulty, timeSpent })
      });
    } catch (e) {
      console.error('Failed to report stats:', e);
    }
  }
}

export const syncService = new SyncService();
