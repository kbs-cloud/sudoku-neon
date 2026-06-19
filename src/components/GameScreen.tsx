import React from 'react';
import { ShieldAlert, CheckSquare } from 'lucide-react';
import type { SudokuState } from '../game/gameState';
import { GameBoard } from './GameBoard';
import { Controls } from './Controls';
import { HintToast } from './HintToast';

export interface GameScreenProps {
  activeMatch: SudokuState | null;
  isNoteMode: boolean;
  setIsNoteMode: React.Dispatch<React.SetStateAction<boolean>>;
  selectedNumber: number | null;
  isPaused: boolean;
  setIsPaused: React.Dispatch<React.SetStateAction<boolean>>;
  showErrors: boolean;
  hintVisible: boolean;
  hintMessage: string;
  hintHasMoreDetail: boolean;
  onCellClick: (r: number, c: number) => void;
  onNumberPadClick: (num: number) => void;
  onErrorFlash: () => void;
  onHint: () => void;
  onHintMoreDetail: () => void;
  onHintDismiss: () => void;
  onNewGame: (diff: 'easy' | 'medium' | 'hard' | 'expert') => void;
}

export const GameScreen: React.FC<GameScreenProps> = ({
  activeMatch,
  isNoteMode,
  setIsNoteMode,
  selectedNumber,
  isPaused,
  setIsPaused,
  showErrors,
  hintVisible,
  hintMessage,
  hintHasMoreDetail,
  onCellClick,
  onNumberPadClick,
  onErrorFlash,
  onHint,
  onHintMoreDetail,
  onHintDismiss,
  onNewGame,
}) => {
  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  if (!activeMatch) return null;

  return (
    <main className="main-content">
      {/* Left column: game board */}
      <div className="board-column glass-panel">
        {/* Header Stats Info */}
        <div className="stats-bar">
          <div className="stats-item">
            <span className="stats-label">MATRIX:</span>
            <span className={`stats-val ${activeMatch.difficulty}`}>
              {activeMatch.difficulty.toUpperCase()}
            </span>
          </div>
          <div className="stats-item">
            <span className="stats-label">TIME ELAPSED:</span>
            <span className="stats-val">{formatTimer(activeMatch.timeSpent)}</span>
          </div>
          <div className="stats-item">
            <button 
              onClick={() => setIsPaused(p => !p)} 
              style={{
                background: 'none',
                border: 'none',
                color: isPaused ? 'var(--neon-green)' : 'var(--neon-pink)',
                cursor: 'pointer',
                fontFamily: 'var(--font-mono)',
                fontWeight: 'bold',
                fontSize: '13px'
              }}
            >
              {isPaused ? '[ RESUME ]' : '[ PAUSE ]'}
            </button>
          </div>
        </div>

        {/* Canvas Board Container */}
        <div style={{ position: 'relative', width: '100%', display: 'flex', justifyContent: 'center' }}>
          {!isPaused && (
            <GameBoard
              initialGrid={activeMatch.initialGrid}
              currentGrid={activeMatch.currentGrid}
              notesGrid={activeMatch.notesGrid}
              solutionGrid={activeMatch.solutionGrid}
              selectedNumber={selectedNumber}
              onCellClick={onCellClick}
              showErrors={showErrors}
            />
          )}

          {isPaused && (
            <div className="win-overlay" style={{ background: 'rgba(6, 3, 14, 0.95)' }}>
              <ShieldAlert size={48} color="var(--neon-pink)" />
              <h2 className="win-title" style={{ color: 'var(--neon-pink)', textShadow: '0 0 10px var(--neon-pink)' }}>DECIPHER PAUSED</h2>
              <p style={{ color: '#64748b', fontFamily: 'var(--font-mono)' }}>Select resume to reveal matrix parameters.</p>
              <button 
                className="win-btn" 
                style={{ background: 'var(--neon-pink)', boxShadow: '0 0 15px var(--neon-pink)' }} 
                onClick={() => setIsPaused(false)}
              >
                RESUME MATRIX
              </button>
            </div>
          )}

          {/* Win success screen */}
          {activeMatch.status === 'won' && (
            <div className="win-overlay">
              <CheckSquare size={54} color="var(--neon-green)" />
              <h2 className="win-title">MATRIX CLEARED</h2>
              <div className="win-stats">
                <div>Decryption Difficulty: {activeMatch.difficulty.toUpperCase()}</div>
                <div>Record Time: {formatTimer(activeMatch.timeSpent)} elapsed</div>
              </div>
              <button className="win-btn" onClick={() => onNewGame(activeMatch.difficulty)}>
                INITIALIZE NEW MATRIX
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Right column: controls */}
      <div className="sidebar-column" style={{ display: 'flex', flexDirection: 'column', gap: '24px', width: '100%' }}>
        {/* Controls pad */}
        <div className="glass-panel" style={{ position: 'relative' }}>
          <Controls
            isNoteMode={isNoteMode}
            onNoteModeToggle={() => setIsNoteMode(!isNoteMode)}
            onNumberPadClick={onNumberPadClick}
            onErrorFlash={onErrorFlash}
            onHint={onHint}
            onNewGame={onNewGame}
            difficulty={activeMatch.difficulty}
            selectedNumber={selectedNumber}
          />

          {/* Progressive Hint Toast — shown inside the controls panel */}
          {hintVisible && (
            <HintToast
              message={hintMessage}
              hasMoreDetail={hintHasMoreDetail}
              onMoreDetail={onHintMoreDetail}
              onDismiss={onHintDismiss}
            />
          )}
        </div>
      </div>
    </main>
  );
};
