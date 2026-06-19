import React from 'react';
import { Play, Sparkles } from 'lucide-react';
import type { SudokuState } from '../game/gameState';
import { SyncManager } from './SyncManager';

export interface HomeScreenProps {
  activeMatch: SudokuState | null;
  matches: SudokuState[];
  playOnline: boolean;
  user: any | null;
  setCurrentScreen: (screen: 'home' | 'game') => void;
  onNewGame: (diff: 'easy' | 'medium' | 'hard' | 'expert') => void;
  onLoadMatch: (match: SudokuState) => void;
  onDeleteMatch: (id: string) => void;
  triggerSync: (silent?: boolean) => Promise<void>;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  activeMatch,
  matches,
  playOnline,
  user,
  setCurrentScreen,
  onNewGame,
  onLoadMatch,
  onDeleteMatch,
  triggerSync,
}) => {
  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className="home-container">
      {/* Cyberpunk Welcome Hero */}
      <div className="home-hero glass-panel">
        <Sparkles className="logo-icon hero-logo" size={48} />
        <h2 className="hero-title">SUDOKU NEON DECRYPTION CORE</h2>
        <p className="hero-subtitle">Matrix Logical Node Solver — Standalone Terminal</p>
      </div>

      <div className="home-grid">
        {/* Left Box: New decryptions launcher & continue option */}
        <div className="glass-panel home-launcher">
          <h3 className="section-title">
            <Sparkles size={16} className="title-icon" />
            <span>INITIALIZE NEW DECRYPTION</span>
          </h3>
          
          {activeMatch && activeMatch.status === 'in_progress' && (
            <button 
              className="continue-btn" 
              onClick={() => setCurrentScreen('game')}
            >
              <Play size={16} />
              <span>CONTINUE ACTIVE DECRYPTION ({activeMatch.difficulty.toUpperCase()} - {formatTimer(activeMatch.timeSpent)})</span>
            </button>
          )}

          <div className="difficulty-launcher">
            <p className="launcher-desc">Select decryptor difficulty module to spin up a new grid:</p>
            <div className="difficulty-grid">
              <button onClick={() => onNewGame('easy')} className="diff-launch-btn easy">
                <span className="diff-title">EASY</span>
                <span className="diff-desc">Level 1 parameters</span>
              </button>
              <button onClick={() => onNewGame('medium')} className="diff-launch-btn medium">
                <span className="diff-title">MEDIUM</span>
                <span className="diff-desc">Level 2 parameters</span>
              </button>
              <button onClick={() => onNewGame('hard')} className="diff-launch-btn hard">
                <span className="diff-title">HARD</span>
                <span className="diff-desc">Level 3 parameters</span>
              </button>
              <button onClick={() => onNewGame('expert')} className="diff-launch-btn expert">
                <span className="diff-title">EXPERT</span>
                <span className="diff-desc">Level 4 parameters</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Box: Saved Decryptions & Sync status */}
        <div className="glass-panel home-sync">
          <SyncManager
            isOnline={playOnline && !!user}
            username={user ? user.displayName || user.email : null}
            matches={matches}
            onSync={() => triggerSync(false)}
            onLoadMatch={onLoadMatch}
            onDeleteMatch={onDeleteMatch}
          />
        </div>
      </div>
    </div>
  );
};
