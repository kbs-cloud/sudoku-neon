import React, { useRef, useEffect, useState } from 'react';
import { getIncorrectCells } from '../game/gameState';

interface GameBoardProps {
  initialGrid: number[][];
  currentGrid: number[][];
  notesGrid: number[][][];
  solutionGrid: number[][];
  selectedNumber: number | null;
  onCellClick: (row: number, col: number) => void;
  showErrors: boolean;
}

export const GameBoard: React.FC<GameBoardProps> = ({
  initialGrid,
  currentGrid,
  notesGrid,
  solutionGrid,
  selectedNumber,
  onCellClick,
  showErrors
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [boardSize, setBoardSize] = useState(400);

  // Resize handler to keep canvas square and responsive
  useEffect(() => {
    if (!containerRef.current) return;
    
    const handleResize = () => {
      const container = containerRef.current;
      if (!container) return;
      
      const width = container.clientWidth;
      const isSideBySide = window.innerWidth > 850 || (window.innerWidth >= 568 && window.innerHeight <= 480);
      const pad = isSideBySide ? 160 : 450;
      const maxHeight = window.innerHeight - pad;
      const size = Math.max(220, Math.min(width, maxHeight, 500));
      setBoardSize(size);
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Drawing loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // High DPI support
    const dpr = window.devicePixelRatio || 1;
    canvas.width = boardSize * dpr;
    canvas.height = boardSize * dpr;
    ctx.scale(dpr, dpr);
    canvas.style.width = `${boardSize}px`;
    canvas.style.height = `${boardSize}px`;

    const cellSize = boardSize / 9;
    const incorrectMap = getIncorrectCells(currentGrid, solutionGrid);

    // 1. Clear background
    ctx.fillStyle = '#080415';
    ctx.fillRect(0, 0, boardSize, boardSize);

    // 2. Draw cell highlights — only matching-number highlight
    if (selectedNumber !== null && selectedNumber > 0) {
      for (let r = 0; r < 9; r++) {
        for (let c = 0; c < 9; c++) {
          if (currentGrid[r][c] === selectedNumber) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
            ctx.fillRect(c * cellSize, r * cellSize, cellSize, cellSize);
          }
        }
      }
    }

    // 3. Draw Grid Lines (Neon Synthwave Theme)
    for (let i = 0; i <= 9; i++) {
      const pos = i * cellSize;
      const isThick = i % 3 === 0;

      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, boardSize);
      ctx.moveTo(0, pos);
      ctx.lineTo(boardSize, pos);

      if (isThick) {
        ctx.strokeStyle = '#00f0ff';
        ctx.lineWidth = 3;
        ctx.shadowColor = '#00f0ff';
        ctx.shadowBlur = 4;
      } else {
        ctx.strokeStyle = 'rgba(255, 0, 127, 0.35)';
        ctx.lineWidth = 1;
        ctx.shadowBlur = 0;
      }
      ctx.stroke();
    }
    ctx.shadowBlur = 0;

    // 4. Draw Numbers & Candidates
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const x = c * cellSize + cellSize / 2;
        const y = r * cellSize + cellSize / 2;
        const num = currentGrid[r][c];

        if (num > 0) {
          const isInitial = initialGrid[r][c] !== 0;
          const isIncorrect = showErrors && incorrectMap[r][c];

          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = `bold ${cellSize * 0.45}px 'Share Tech Mono', monospace`;

          if (isInitial) {
            ctx.fillStyle = '#00f0ff';
            ctx.shadowColor = '#00f0ff';
            ctx.shadowBlur = 2;
          } else if (isIncorrect) {
            ctx.fillStyle = '#ff0055';
            ctx.shadowColor = '#ff0055';
            ctx.shadowBlur = 4;
          } else {
            ctx.fillStyle = '#39ff14';
            ctx.shadowColor = '#39ff14';
            ctx.shadowBlur = 2;
          }

          ctx.fillText(num.toString(), x, y);
          ctx.shadowBlur = 0;
        } else {
          // Draw Candidates (pencil marks)
          const notes = notesGrid[r][c];
          if (notes.length > 0) {
            ctx.font = `${cellSize * 0.22}px 'Share Tech Mono', sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';

            notes.forEach(note => {
              const subRow = Math.floor((note - 1) / 3);
              const subCol = (note - 1) % 3;
              const subX = (c * cellSize) + (subCol * cellSize / 3) + cellSize / 6;
              const subY = (r * cellSize) + (subRow * cellSize / 3) + cellSize / 6;

              // Highlight matching candidate in gold
              if (note === selectedNumber) {
                ctx.fillStyle = 'rgba(255, 200, 0, 0.95)';
              } else {
                ctx.fillStyle = 'rgba(226, 232, 240, 0.7)';
              }
              ctx.fillText(note.toString(), subX, subY);
            });
          }
        }
      }
    }

  }, [initialGrid, currentGrid, notesGrid, solutionGrid, selectedNumber, boardSize, showErrors]);

  // Handle canvas clicks/taps
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    const cellSize = boardSize / 9;
    const col = Math.floor(clickX / cellSize);
    const row = Math.floor(clickY / cellSize);

    if (row >= 0 && row < 9 && col >= 0 && col < 9) {
      onCellClick(row, col);
    }
  };

  return (
    <div 
      ref={containerRef} 
      style={{
        width: '100%',
        height: '100%',
        minHeight: '280px',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        padding: '8px',
        boxSizing: 'border-box'
      }}
    >
      <canvas 
        ref={canvasRef} 
        onClick={handleCanvasClick}
        style={{
          borderRadius: '12px',
          boxShadow: '0 0 20px rgba(0, 240, 255, 0.1), inset 0 0 20px rgba(255, 0, 127, 0.1)',
          cursor: selectedNumber !== null ? 'crosshair' : 'default',
          background: '#080415',
          border: '1px solid rgba(255, 255, 255, 0.05)'
        }}
      />
    </div>
  );
};
export default GameBoard;
