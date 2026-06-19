import React from 'react';
import { Pencil, Sparkles, AlertTriangle } from 'lucide-react';

interface ControlsProps {
  isNoteMode: boolean;
  onNoteModeToggle: () => void;
  onNumberPadClick: (num: number) => void;
  onErrorFlash: () => void;
  onHint: () => void;
  onNewGame: (difficulty: 'easy' | 'medium' | 'hard' | 'expert') => void;
  difficulty: string;
  selectedNumber: number | null;
}

export const Controls: React.FC<ControlsProps> = ({
  isNoteMode,
  onNoteModeToggle,
  onNumberPadClick,
  onErrorFlash,
  onHint,
  onNewGame,
  difficulty,
  selectedNumber,
}) => {
  const numbers = [1, 2, 3, 4, 5, 6, 7, 8, 9];

  return (
    <div className="controls-panel">
      {/* Function Row */}
      <div className="function-row">
        <button
          className={`action-btn ${isNoteMode ? 'active' : ''}`}
          onClick={onNoteModeToggle}
          title="Toggle Candidates Mode (N)"
        >
          <Pencil size={18} className="icon" />
          <span>CANDIDATES</span>
        </button>

        <button
          className="action-btn error-flash-btn"
          onClick={onErrorFlash}
          title="Flash detectable errors for 2 seconds"
        >
          <AlertTriangle size={18} className="icon" />
          <span>CHECK ERRORS</span>
        </button>

        <button
          className="action-btn hint"
          onClick={onHint}
          title="Get a hint (H)"
        >
          <Sparkles size={18} className="icon" />
          <span>HINT</span>
        </button>
      </div>

      {/* Number Pad */}
      <div className="number-pad">
        {numbers.map(num => (
          <button
            key={num}
            className={`number-btn${selectedNumber === num ? ' active' : ''}`}
            onClick={() => onNumberPadClick(num)}
          >
            {num}
          </button>
        ))}
      </div>

      {/* Difficulty select and new game */}
      <div className="difficulty-controls">
        <div className="diff-label">Active Matrix: <span className="diff-val">{difficulty.toUpperCase()}</span></div>
        <div className="diff-buttons">
          <button onClick={() => onNewGame('easy')} className="diff-btn easy">EASY</button>
          <button onClick={() => onNewGame('medium')} className="diff-btn medium">MED</button>
          <button onClick={() => onNewGame('hard')} className="diff-btn hard">HARD</button>
          <button onClick={() => onNewGame('expert')} className="diff-btn expert">EXPT</button>
        </div>
      </div>
    </div>
  );
};
export default Controls;
