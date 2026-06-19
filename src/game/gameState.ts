export interface SudokuState {
  id: string;
  difficulty: 'easy' | 'medium' | 'hard' | 'expert';
  initialGrid: number[][]; // 9x9, 0 represents empty
  currentGrid: number[][]; // 9x9, 0 represents empty
  notesGrid: number[][][]; // 9x9x9 array of pencil marks (active numbers 1-9 in each cell)
  solutionGrid: number[][]; // 9x9 solution
  timeSpent: number; // in seconds
  status: 'in_progress' | 'won' | 'abandoned';
  createdAt: string;
  updatedAt: string;
}

// Generate an empty 9x9 grid
export function createEmptyGrid(): number[][] {
  return Array.from({ length: 9 }, () => Array(9).fill(0));
}

// Generate empty 9x9x9 notes grid
export function createEmptyNotesGrid(): number[][][] {
  return Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => []));
}

// Check if placing val at (row, col) in grid is valid
export function isValid(grid: number[][], row: number, col: number, val: number): boolean {
  // Check row
  for (let x = 0; col < 9 && x < 9; x++) {
    if (x !== col && grid[row][x] === val) return false;
  }
  // Check col
  for (let x = 0; row < 9 && x < 9; x++) {
    if (x !== row && grid[x][col] === val) return false;
  }
  // Check 3x3 box
  const boxRowStart = row - (row % 3);
  const boxColStart = col - (col % 3);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      const r = boxRowStart + i;
      const c = boxColStart + j;
      if ((r !== row || c !== col) && grid[r][c] === val) return false;
    }
  }
  return true;
}

// Backtracking solver
export function solveSudoku(grid: number[][]): boolean {
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 9; col++) {
      if (grid[row][col] === 0) {
        for (let val = 1; val <= 9; val++) {
          if (isValid(grid, row, col, val)) {
            grid[row][col] = val;
            if (solveSudoku(grid)) {
              return true;
            }
            grid[row][col] = 0; // backtrack
          }
        }
        return false;
      }
    }
  }
  return true;
}

// Shuffle helper
function shuffle(array: number[]): number[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Generate a fully solved Sudoku board
export function generateSolvedGrid(): number[][] {
  const grid = createEmptyGrid();
  
  // Fill diagonal 3x3 boxes first (they are independent)
  for (let i = 0; i < 9; i += 3) {
    const numbers = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    let index = 0;
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        grid[i + row][i + col] = numbers[index++];
      }
    }
  }

  // Use backtracking to fill the remaining cells
  const fillRemaining = (row: number, col: number): boolean => {
    if (col >= 9 && row < 8) {
      row++;
      col = 0;
    }
    if (row >= 9 && col >= 9) return true;

    // Skip already filled diagonal boxes
    if (row < 3) {
      if (col < 3) col = 3;
    } else if (row < 6) {
      if (col === Math.floor(row / 3) * 3) col += 3;
    } else {
      if (col === 6) {
        row++;
        col = 0;
        if (row >= 9) return true;
      }
    }

    for (let num = 1; num <= 9; num++) {
      if (isValid(grid, row, col, num)) {
        grid[row][col] = num;
        if (fillRemaining(row, col + 1)) return true;
        grid[row][col] = 0;
      }
    }
    return false;
  };

  fillRemaining(0, 3);
  return grid;
}

// Generate new game state
export function initializeGame(options: {
  id?: string;
  difficulty?: 'easy' | 'medium' | 'hard' | 'expert';
}): SudokuState {
  const difficulty = options.difficulty || 'medium';
  const solved = generateSolvedGrid();
  
  // Copy to initial grid
  const initial = solved.map(row => [...row]);
  
  // Determine how many cells to clear based on difficulty
  let cellsToRemove = 40;
  switch (difficulty) {
    case 'easy': cellsToRemove = 35; break;   // ~46 clues remaining
    case 'medium': cellsToRemove = 45; break; // ~36 clues remaining
    case 'hard': cellsToRemove = 52; break;   // ~29 clues remaining
    case 'expert': cellsToRemove = 58; break; // ~23 clues remaining
  }

  const cells = [];
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      cells.push({ r, c });
    }
  }
  const shuffledCells = shuffle(cells as any) as any;

  // Remove cells
  let removedCount = 0;
  for (const cell of shuffledCells) {
    if (removedCount >= cellsToRemove) break;
    initial[cell.r][cell.c] = 0;
    removedCount++;
  }

  const current = initial.map(row => [...row]);
  const notes = createEmptyNotesGrid();
  const now = new Date().toISOString();

  // Simple UUID helper for offline generation
  const matchId = options.id || 'match_' + Math.random().toString(36).substring(2, 15) + '_' + Date.now().toString(36);

  return {
    id: matchId,
    difficulty,
    initialGrid: initial,
    currentGrid: current,
    notesGrid: notes,
    solutionGrid: solved,
    timeSpent: 0,
    status: 'in_progress',
    createdAt: now,
    updatedAt: now
  };
}

// Apply move action to state
export function executeAction(
  state: SudokuState,
  action: {
    type: 'set_number' | 'toggle_note' | 'erase' | 'hint' | 'tick_time';
    row?: number;
    col?: number;
    value?: number;
  }
): SudokuState {
  const nextState = {
    ...state,
    initialGrid: state.initialGrid.map(row => [...row]),
    currentGrid: state.currentGrid.map(row => [...row]),
    solutionGrid: state.solutionGrid.map(row => [...row]),
    notesGrid: state.notesGrid.map(row => row.map(cell => [...cell])),
    updatedAt: new Date().toISOString()
  };

  if (nextState.status !== 'in_progress' && action.type !== 'tick_time') {
    return nextState;
  }

  const { row, col, value } = action;

  switch (action.type) {
    case 'tick_time':
      nextState.timeSpent += 1;
      // Don't update updatedAt for time ticks, keeps sync updates clean
      nextState.updatedAt = state.updatedAt;
      break;

    case 'set_number':
      if (row === undefined || col === undefined || value === undefined) break;
      // Cannot edit initial clues
      if (nextState.initialGrid[row][col] !== 0) break;

      nextState.currentGrid[row][col] = value;
      // Clear notes in that cell
      nextState.notesGrid[row][col] = [];
      
      // Check win condition
      if (checkIsBoardCompleteAndCorrect(nextState.currentGrid, nextState.solutionGrid)) {
        nextState.status = 'won';
      }
      break;

    case 'toggle_note':
      if (row === undefined || col === undefined || value === undefined) break;
      if (nextState.initialGrid[row][col] !== 0) break;
      // Cannot set notes if number is filled
      if (nextState.currentGrid[row][col] !== 0) break;

      const currentNotes = nextState.notesGrid[row][col];
      if (currentNotes.includes(value)) {
        nextState.notesGrid[row][col] = currentNotes.filter(n => n !== value);
      } else {
        nextState.notesGrid[row][col] = [...currentNotes, value].sort();
      }
      break;

    case 'erase':
      if (row === undefined || col === undefined) break;
      if (nextState.initialGrid[row][col] !== 0) break;

      nextState.currentGrid[row][col] = 0;
      nextState.notesGrid[row][col] = [];
      break;

    case 'hint':
      if (row === undefined || col === undefined) {
        // Find a random empty cell to fill as a hint
        const emptyCells = [];
        for (let r = 0; r < 9; r++) {
          for (let c = 0; c < 9; c++) {
            if (nextState.currentGrid[r][c] === 0) {
              emptyCells.push({ r, c });
            }
          }
        }
        if (emptyCells.length > 0) {
          const randomCell = emptyCells[Math.floor(Math.random() * emptyCells.length)];
          nextState.currentGrid[randomCell.r][randomCell.c] = nextState.solutionGrid[randomCell.r][randomCell.c];
          nextState.notesGrid[randomCell.r][randomCell.c] = [];
        }
      } else {
        if (nextState.initialGrid[row][col] === 0) {
          nextState.currentGrid[row][col] = nextState.solutionGrid[row][col];
          nextState.notesGrid[row][col] = [];
        }
      }
      // Check win condition after hint
      if (checkIsBoardCompleteAndCorrect(nextState.currentGrid, nextState.solutionGrid)) {
        nextState.status = 'won';
      }
      break;
  }

  return nextState;
}

// Compare current board with solution
export function checkIsBoardCompleteAndCorrect(current: number[][], solution: number[][]): boolean {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (current[r][c] !== solution[r][c]) {
        return false;
      }
    }
  }
  return true;
}

// Check if a board has any incorrect numbers entered (compared to the solution)
export function getIncorrectCells(current: number[][], solution: number[][]): boolean[][] {
  const incorrect = Array.from({ length: 9 }, () => Array(9).fill(false));
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (current[r][c] !== 0 && current[r][c] !== solution[r][c]) {
        incorrect[r][c] = true;
      }
    }
  }
  return incorrect;
}
