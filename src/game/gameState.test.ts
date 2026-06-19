import { describe, it, expect } from 'vitest';
import { 
  initializeGame, 
  executeAction, 
  isValid, 
  checkIsBoardCompleteAndCorrect,
  getIncorrectCells,
  createEmptyGrid
} from './gameState';

describe('Sudoku Game Initialization', () => {
  it('should initialize a valid Sudoku state', () => {
    const state = initializeGame({ difficulty: 'easy' });
    expect(state.id).toBeDefined();
    expect(state.difficulty).toBe('easy');
    expect(state.status).toBe('in_progress');
    expect(state.timeSpent).toBe(0);
    expect(state.initialGrid.length).toBe(9);
    expect(state.currentGrid.length).toBe(9);
    expect(state.solutionGrid.length).toBe(9);
    expect(state.notesGrid.length).toBe(9);
  });

  it('should generate puzzle grids that conform to difficulty clues limits', () => {
    const easyState = initializeGame({ difficulty: 'easy' });
    const expertState = initializeGame({ difficulty: 'expert' });

    let easyCluesCount = 0;
    let expertCluesCount = 0;

    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (easyState.initialGrid[r][c] !== 0) easyCluesCount++;
        if (expertState.initialGrid[r][c] !== 0) expertCluesCount++;
      }
    }

    expect(easyCluesCount).toBeGreaterThan(expertCluesCount);
  });
});

describe('Sudoku Validations and Operations', () => {
  it('should validate unique placements correctly', () => {
    const grid = createEmptyGrid();
    grid[0][0] = 5;
    expect(isValid(grid, 0, 1, 5)).toBe(false); // same row conflict
    expect(isValid(grid, 1, 0, 5)).toBe(false); // same column conflict
    expect(isValid(grid, 1, 1, 5)).toBe(false); // same box conflict
    expect(isValid(grid, 0, 1, 3)).toBe(true);  // non-conflicting placement
  });

  it('should handle set_number actions and lock initial clues', () => {
    const state = initializeGame({ difficulty: 'medium' });
    
    // Find an empty cell and a filled cell
    let emptyRow = 0, emptyCol = 0;
    let filledRow = 0, filledCol = 0;
    let foundEmpty = false, foundFilled = false;

    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (state.initialGrid[r][c] === 0 && !foundEmpty) {
          emptyRow = r;
          emptyCol = c;
          foundEmpty = true;
        }
        if (state.initialGrid[r][c] !== 0 && !foundFilled) {
          filledRow = r;
          filledCol = c;
          foundFilled = true;
        }
      }
    }

    // Try setting a number in an empty cell
    const state2 = executeAction(state, { 
      type: 'set_number', 
      row: emptyRow, 
      col: emptyCol, 
      value: 9 
    });
    expect(state2.currentGrid[emptyRow][emptyCol]).toBe(9);

    // Try setting a number in a locked initial clue cell (should be ignored)
    const originalValue = state.initialGrid[filledRow][filledCol];
    const state3 = executeAction(state, {
      type: 'set_number',
      row: filledRow,
      col: filledCol,
      value: originalValue === 9 ? 1 : 9
    });
    expect(state3.currentGrid[filledRow][filledCol]).toBe(originalValue);
  });

  it('should handle pencil marks notes toggling', () => {
    const state = initializeGame({ difficulty: 'medium' });
    let emptyRow = 0, emptyCol = 0;

    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (state.initialGrid[r][c] === 0) {
          emptyRow = r;
          emptyCol = c;
          break;
        }
      }
    }

    // Toggle note on
    const state2 = executeAction(state, {
      type: 'toggle_note',
      row: emptyRow,
      col: emptyCol,
      value: 4
    });
    expect(state2.notesGrid[emptyRow][emptyCol]).toContain(4);

    // Toggle note off
    const state3 = executeAction(state2, {
      type: 'toggle_note',
      row: emptyRow,
      col: emptyCol,
      value: 4
    });
    expect(state3.notesGrid[emptyRow][emptyCol]).not.toContain(4);
  });

  it('should accurately detect game won condition', () => {
    const state = initializeGame({ difficulty: 'easy' });
    
    // Create state where all empty cells are filled with solution values
    let winningState = state;
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (state.initialGrid[r][c] === 0) {
          winningState = executeAction(winningState, {
            type: 'set_number',
            row: r,
            col: c,
            value: state.solutionGrid[r][c]
          });
        }
      }
    }

    expect(winningState.status).toBe('won');
    expect(checkIsBoardCompleteAndCorrect(winningState.currentGrid, winningState.solutionGrid)).toBe(true);
  });

  it('should identify incorrect cells accurately', () => {
    const solution = [
      [1, 2, 3, 4, 5, 6, 7, 8, 9],
      [4, 5, 6, 7, 8, 9, 1, 2, 3],
      [7, 8, 9, 1, 2, 3, 4, 5, 6],
      [2, 3, 4, 5, 6, 7, 8, 9, 1],
      [5, 6, 7, 8, 9, 1, 2, 3, 4],
      [8, 9, 1, 2, 3, 4, 5, 6, 7],
      [3, 4, 5, 6, 7, 8, 9, 1, 2],
      [6, 7, 8, 9, 1, 2, 3, 4, 5],
      [9, 1, 2, 3, 4, 5, 6, 7, 8]
    ];
    const current = solution.map(row => [...row]);
    current[0][0] = 9; // Incorrect (should be 1)
    
    const incorrectMap = getIncorrectCells(current, solution);
    expect(incorrectMap[0][0]).toBe(true);
    expect(incorrectMap[0][1]).toBe(false);
  });
});
