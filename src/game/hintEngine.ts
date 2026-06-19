/**
 * Sudoku Neon — Progressive Hint Engine
 *
 * Uses well-known Sudoku solving techniques to detect applicable moves and
 * returns escalating hint text. Each call to `getHint` with a higher `level`
 * reveals more detail about the same found technique (technique name → region
 * → specific cell). No numbers are ever placed — purely informational.
 *
 * Techniques (in ascending complexity):
 *   1. Naked Single      — one candidate remains in a cell
 *   2. Hidden Single     — a number can only fit in one cell in a unit
 *   3. Naked Pair        — two cells in a unit share only two candidates
 *   4. Pointing Pair     — box candidates aligned to one row/col
 *   5. Box-Line Reduce   — row/col candidates confined to one box
 */

// ─── Types ────────────────────────────────────────────────────────────────────

export interface HintResult {
  /** The hint text to display to the player */
  message: string;
  /** Whether more detail is available (i.e., user can press hint again) */
  hasMoreDetail: boolean;
  /** Internal technique key used for consecutive presses */
  techniqueKey: string;
  /** 0-based hint detail level (0 = technique name, 1 = region, 2 = specific cell) */
  level: number;
}

interface FoundTechnique {
  key: string;
  techniqueName: string;
  // Level-0 message: just technique name
  level0: string;
  // Level-1 message: region/box/row/col
  level1: string;
  // Level-2 message: specific cell
  level2: string;
}

// ─── Candidate Computation ────────────────────────────────────────────────────

/**
 * Compute all valid candidates for every empty cell in the grid.
 * Returns a 9x9 array; non-empty cells have an empty candidate set.
 */
export function computeCandidates(grid: number[][]): Set<number>[][] {
  const candidates: Set<number>[][] = Array.from({ length: 9 }, () =>
    Array.from({ length: 9 }, () => new Set<number>())
  );

  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (grid[r][c] !== 0) continue; // Already filled

      const used = new Set<number>();

      // Row peers
      for (let x = 0; x < 9; x++) {
        if (grid[r][x] !== 0) used.add(grid[r][x]);
      }
      // Col peers
      for (let x = 0; x < 9; x++) {
        if (grid[x][c] !== 0) used.add(grid[x][c]);
      }
      // Box peers
      const br = Math.floor(r / 3) * 3;
      const bc = Math.floor(c / 3) * 3;
      for (let dr = 0; dr < 3; dr++) {
        for (let dc = 0; dc < 3; dc++) {
          if (grid[br + dr][bc + dc] !== 0) used.add(grid[br + dr][bc + dc]);
        }
      }

      for (let v = 1; v <= 9; v++) {
        if (!used.has(v)) candidates[r][c].add(v);
      }
    }
  }

  return candidates;
}

// ─── Human-readable labels ────────────────────────────────────────────────────

function boxName(boxIndex: number): string {
  const names = [
    'Box 1 (top-left)', 'Box 2 (top-center)', 'Box 3 (top-right)',
    'Box 4 (middle-left)', 'Box 5 (center)', 'Box 6 (middle-right)',
    'Box 7 (bottom-left)', 'Box 8 (bottom-center)', 'Box 9 (bottom-right)'
  ];
  return names[boxIndex] ?? `Box ${boxIndex + 1}`;
}

function rowName(r: number): string {
  return `Row ${r + 1}`;
}

function colName(c: number): string {
  return `Column ${c + 1}`;
}

function cellName(r: number, c: number): string {
  return `Row ${r + 1}, Column ${c + 1}`;
}

// ─── Technique Detectors ──────────────────────────────────────────────────────

/** Naked Single: a cell with exactly one candidate */
function findNakedSingle(candidates: Set<number>[][]): FoundTechnique | null {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (candidates[r][c].size === 1) {
        const boxIdx = Math.floor(r / 3) * 3 + Math.floor(c / 3);
        return {
          key: 'naked_single',
          techniqueName: 'Naked Single',
          level0: `💡 Try looking for a **Naked Single** — a cell that has only one possible number left.`,
          level1: `💡 Look at **${boxName(boxIdx)}**. One cell there has only a single candidate remaining.`,
          level2: `💡 Check **${cellName(r, c)}**. Only one number can possibly go there — figure out which digit is left!`
        };
      }
    }
  }
  return null;
}

/** Hidden Single: in a row, col, or box, a number can go in only one cell */
function findHiddenSingle(candidates: Set<number>[][]): FoundTechnique | null {
  // Check rows
  for (let r = 0; r < 9; r++) {
    for (let v = 1; v <= 9; v++) {
      const cols = [];
      for (let c = 0; c < 9; c++) {
        if (candidates[r][c].has(v)) cols.push(c);
      }
      if (cols.length === 1) {
        const c = cols[0];
        return {
          key: 'hidden_single_row',
          techniqueName: 'Hidden Single',
          level0: `💡 Try the **Hidden Single** technique — a number that can only fit in one cell within a row, column, or box.`,
          level1: `💡 Examine **${rowName(r)}**. One of the missing numbers can only be placed in a single cell there.`,
          level2: `💡 In **${rowName(r)}**, look at **${cellName(r, c)}**. Only that cell can hold a certain digit — compare what's already in that row!`
        };
      }
    }
  }

  // Check cols
  for (let c = 0; c < 9; c++) {
    for (let v = 1; v <= 9; v++) {
      const rows = [];
      for (let r = 0; r < 9; r++) {
        if (candidates[r][c].has(v)) rows.push(r);
      }
      if (rows.length === 1) {
        const r = rows[0];
        return {
          key: 'hidden_single_col',
          techniqueName: 'Hidden Single',
          level0: `💡 Try the **Hidden Single** technique — a number that can only fit in one cell within a row, column, or box.`,
          level1: `💡 Examine **${colName(c)}**. One of the missing numbers can only be placed in a single cell there.`,
          level2: `💡 In **${colName(c)}**, focus on **${cellName(r, c)}**. Only that cell can hold a particular digit — check what's already in that column!`
        };
      }
    }
  }

  // Check boxes
  for (let boxR = 0; boxR < 3; boxR++) {
    for (let boxC = 0; boxC < 3; boxC++) {
      for (let v = 1; v <= 9; v++) {
        const cells: { r: number; c: number }[] = [];
        for (let dr = 0; dr < 3; dr++) {
          for (let dc = 0; dc < 3; dc++) {
            const r = boxR * 3 + dr;
            const c = boxC * 3 + dc;
            if (candidates[r][c].has(v)) cells.push({ r, c });
          }
        }
        if (cells.length === 1) {
          const { r, c } = cells[0];
          const boxIdx = boxR * 3 + boxC;
          return {
            key: 'hidden_single_box',
            techniqueName: 'Hidden Single',
            level0: `💡 Try the **Hidden Single** technique — a number that can only fit in one cell within a row, column, or box.`,
            level1: `💡 Look at **${boxName(boxIdx)}**. A specific number can only be placed in one cell within that box.`,
            level2: `💡 In **${boxName(boxIdx)}**, the answer is at **${cellName(r, c)}**. Eliminate where other digits already appear in that box!`
          };
        }
      }
    }
  }

  return null;
}

/** Naked Pair: two cells in a unit share exactly the same two candidates */
function findNakedPair(candidates: Set<number>[][]): FoundTechnique | null {
  // Check rows
  for (let r = 0; r < 9; r++) {
    const pairs = [];
    for (let c = 0; c < 9; c++) {
      if (candidates[r][c].size === 2) pairs.push(c);
    }
    for (let i = 0; i < pairs.length; i++) {
      for (let j = i + 1; j < pairs.length; j++) {
        const a = candidates[r][pairs[i]];
        const b = candidates[r][pairs[j]];
        if (a.size === 2 && b.size === 2 && [...a].every(v => b.has(v))) {
          return {
            key: 'naked_pair',
            techniqueName: 'Naked Pair',
            level0: `💡 Try the **Naked Pair** technique — two cells in the same row, column, or box that share only two candidates, eliminating those from the rest of the unit.`,
            level1: `💡 Look at **${rowName(r)}**. Two cells there share the exact same two candidates — they form a Naked Pair you can use to eliminate options.`,
            level2: `💡 In **${rowName(r)}**, the cells at **${colName(pairs[i])}** and **${colName(pairs[j])}** form a Naked Pair. Use them to narrow down other cells in that row!`
          };
        }
      }
    }
  }

  // Check cols
  for (let c = 0; c < 9; c++) {
    const pairs = [];
    for (let r = 0; r < 9; r++) {
      if (candidates[r][c].size === 2) pairs.push(r);
    }
    for (let i = 0; i < pairs.length; i++) {
      for (let j = i + 1; j < pairs.length; j++) {
        const a = candidates[pairs[i]][c];
        const b = candidates[pairs[j]][c];
        if (a.size === 2 && b.size === 2 && [...a].every(v => b.has(v))) {
          return {
            key: 'naked_pair_col',
            techniqueName: 'Naked Pair',
            level0: `💡 Try the **Naked Pair** technique — two cells in the same row, column, or box that share only two candidates.`,
            level1: `💡 Look at **${colName(c)}**. Two cells there form a Naked Pair with the exact same two candidates.`,
            level2: `💡 In **${colName(c)}**, check **${rowName(pairs[i])}** and **${rowName(pairs[j])}** — they're a Naked Pair. Eliminate their shared digits from the rest of the column!`
          };
        }
      }
    }
  }

  // Check boxes
  for (let boxR = 0; boxR < 3; boxR++) {
    for (let boxC = 0; boxC < 3; boxC++) {
      const boxCells: { r: number; c: number }[] = [];
      for (let dr = 0; dr < 3; dr++) {
        for (let dc = 0; dc < 3; dc++) {
          const r = boxR * 3 + dr;
          const c = boxC * 3 + dc;
          if (candidates[r][c].size === 2) boxCells.push({ r, c });
        }
      }
      for (let i = 0; i < boxCells.length; i++) {
        for (let j = i + 1; j < boxCells.length; j++) {
          const a = candidates[boxCells[i].r][boxCells[i].c];
          const b = candidates[boxCells[j].r][boxCells[j].c];
          if (a.size === 2 && b.size === 2 && [...a].every(v => b.has(v))) {
            const boxIdx = boxR * 3 + boxC;
            return {
              key: 'naked_pair_box',
              techniqueName: 'Naked Pair',
              level0: `💡 Try the **Naked Pair** technique — two cells in the same row, column, or box that share only two candidates.`,
              level1: `💡 Look at **${boxName(boxIdx)}**. Two cells there share exactly the same pair of candidates.`,
              level2: `💡 In **${boxName(boxIdx)}**, **${cellName(boxCells[i].r, boxCells[i].c)}** and **${cellName(boxCells[j].r, boxCells[j].c)}** form a Naked Pair. Eliminate those digits from the rest of the box!`
            };
          }
        }
      }
    }
  }

  return null;
}

/** Pointing Pair/Triple: candidates in a box are all in the same row or column */
function findPointingPair(candidates: Set<number>[][]): FoundTechnique | null {
  for (let boxR = 0; boxR < 3; boxR++) {
    for (let boxC = 0; boxC < 3; boxC++) {
      for (let v = 1; v <= 9; v++) {
        const cells: { r: number; c: number }[] = [];
        for (let dr = 0; dr < 3; dr++) {
          for (let dc = 0; dc < 3; dc++) {
            const r = boxR * 3 + dr;
            const c = boxC * 3 + dc;
            if (candidates[r][c].has(v)) cells.push({ r, c });
          }
        }

        if (cells.length < 2 || cells.length > 3) continue;

        const allSameRow = cells.every(cell => cell.r === cells[0].r);
        const allSameCol = cells.every(cell => cell.c === cells[0].c);

        if (allSameRow) {
          const r = cells[0].r;
          // Check if this pointing pair actually eliminates something
          let hasElimination = false;
          for (let c = 0; c < 9; c++) {
            const inBox = Math.floor(c / 3) === boxC;
            if (!inBox && candidates[r][c].has(v)) { hasElimination = true; break; }
          }
          if (hasElimination) {
            const boxIdx = boxR * 3 + boxC;
            return {
              key: 'pointing_pair_row',
              techniqueName: 'Pointing Pair',
              level0: `💡 Try the **Pointing Pair** technique — when a number's candidates in a box all line up in a single row or column, you can eliminate it from the rest of that row or column.`,
              level1: `💡 Look at **${boxName(boxIdx)}**. A number's candidates there all fall in the same row, pointing outside the box.`,
              level2: `💡 In **${boxName(boxIdx)}**, a digit's candidates all sit in **${rowName(r)}**. That means you can eliminate that digit from the rest of ${rowName(r)} outside the box!`
            };
          }
        }

        if (allSameCol) {
          const c = cells[0].c;
          let hasElimination = false;
          for (let r = 0; r < 9; r++) {
            const inBox = Math.floor(r / 3) === boxR;
            if (!inBox && candidates[r][c].has(v)) { hasElimination = true; break; }
          }
          if (hasElimination) {
            const boxIdx = boxR * 3 + boxC;
            return {
              key: 'pointing_pair_col',
              techniqueName: 'Pointing Pair',
              level0: `💡 Try the **Pointing Pair** technique — when a number's candidates in a box all line up in a single row or column.`,
              level1: `💡 Look at **${boxName(boxIdx)}**. A number's candidates all fall in the same column — pointing outward.`,
              level2: `💡 In **${boxName(boxIdx)}**, a digit's candidates all sit in **${colName(c)}**. Eliminate that digit from the rest of ${colName(c)} outside the box!`
            };
          }
        }
      }
    }
  }
  return null;
}

/** Box-Line Reduction: a number in a row/col is confined to one box */
function findBoxLineReduction(candidates: Set<number>[][]): FoundTechnique | null {
  // Row-to-box
  for (let r = 0; r < 9; r++) {
    for (let v = 1; v <= 9; v++) {
      const cols = [];
      for (let c = 0; c < 9; c++) {
        if (candidates[r][c].has(v)) cols.push(c);
      }
      if (cols.length < 2) continue;
      const boxCols = cols.map(c => Math.floor(c / 3));
      if (boxCols.every(bc => bc === boxCols[0])) {
        const boxR = Math.floor(r / 3);
        const boxC = boxCols[0];
        // Check elimination potential
        let hasElimination = false;
        for (let dr = 0; dr < 3; dr++) {
          for (let dc = 0; dc < 3; dc++) {
            const cr = boxR * 3 + dr;
            const cc = boxC * 3 + dc;
            if (cr !== r && candidates[cr][cc].has(v)) { hasElimination = true; break; }
          }
          if (hasElimination) break;
        }
        if (hasElimination) {
          const boxIdx = boxR * 3 + boxC;
          return {
            key: 'box_line_reduce_row',
            techniqueName: 'Box-Line Reduction',
            level0: `💡 Try **Box-Line Reduction** — when a number in a row or column can only go within one box, it can be eliminated from the rest of that box.`,
            level1: `💡 Look at **${rowName(r)}**. All remaining positions for a certain digit fall within a single box — use that!`,
            level2: `💡 In **${rowName(r)}**, a digit is confined to **${boxName(boxIdx)}**. You can eliminate that digit from other cells in ${boxName(boxIdx)} outside of ${rowName(r)}!`
          };
        }
      }
    }
  }

  // Col-to-box
  for (let c = 0; c < 9; c++) {
    for (let v = 1; v <= 9; v++) {
      const rows = [];
      for (let r = 0; r < 9; r++) {
        if (candidates[r][c].has(v)) rows.push(r);
      }
      if (rows.length < 2) continue;
      const boxRows = rows.map(r => Math.floor(r / 3));
      if (boxRows.every(br => br === boxRows[0])) {
        const boxR = boxRows[0];
        const boxC = Math.floor(c / 3);
        let hasElimination = false;
        for (let dr = 0; dr < 3; dr++) {
          for (let dc = 0; dc < 3; dc++) {
            const cr = boxR * 3 + dr;
            const cc = boxC * 3 + dc;
            if (cc !== c && candidates[cr][cc].has(v)) { hasElimination = true; break; }
          }
          if (hasElimination) break;
        }
        if (hasElimination) {
          const boxIdx = boxR * 3 + boxC;
          return {
            key: 'box_line_reduce_col',
            techniqueName: 'Box-Line Reduction',
            level0: `💡 Try **Box-Line Reduction** — when a number in a row or column is confined to one box, it can be eliminated from the rest of that box.`,
            level1: `💡 Look at **${colName(c)}**. All remaining spots for a certain digit are within the same box.`,
            level2: `💡 In **${colName(c)}**, a digit is confined to **${boxName(boxIdx)}**. Eliminate that digit from other cells in ${boxName(boxIdx)} outside of ${colName(c)}!`
          };
        }
      }
    }
  }

  return null;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Get a progressive hint for the current board state.
 *
 * @param grid        The current 9x9 board (0 = empty)
 * @param level       The detail level (0 = technique name only, 1 = region, 2 = specific cell)
 * @param lastKey     The technique key from the previous hint (ensures same technique is used across levels)
 * @returns           A HintResult with the message and metadata
 */
export function getHint(
  grid: number[][],
  level: number,
  lastKey: string | null
): HintResult {
  const candidates = computeCandidates(grid);

  // Check if board is already complete
  let emptyCells = 0;
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (grid[r][c] === 0) emptyCells++;
    }
  }

  if (emptyCells === 0) {
    return {
      message: '✅ The board is already complete! Great work!',
      hasMoreDetail: false,
      techniqueKey: 'complete',
      level: 0
    };
  }

  // Try techniques in ascending complexity
  const detectors = [
    findNakedSingle,
    findHiddenSingle,
    findNakedPair,
    findPointingPair,
    findBoxLineReduction
  ];

  let found: FoundTechnique | null = null;

  // If we have a lastKey from a previous hint press, try to find the same or next technique
  // so that deeper hints are about the same logical move
  for (const detector of detectors) {
    const result = detector(candidates);
    if (result) {
      found = result;
      // If this matches our last technique key, use it (consistent multi-level hint)
      if (lastKey && result.key === lastKey) break;
      // Otherwise just take the first applicable technique
      if (!lastKey) break;
    }
  }

  if (!found) {
    return {
      message: `🧩 This puzzle requires advanced techniques (like X-Wing or guessing) that go beyond what this hint system covers. Try scanning rows, columns, and boxes manually — you might spot something!`,
      hasMoreDetail: false,
      techniqueKey: 'advanced',
      level: 0
    };
  }

  const clampedLevel = Math.min(level, 2);
  let message: string;
  switch (clampedLevel) {
    case 0: message = found.level0; break;
    case 1: message = found.level1; break;
    case 2: message = found.level2; break;
    default: message = found.level2;
  }

  return {
    message,
    hasMoreDetail: clampedLevel < 2,
    techniqueKey: found.key,
    level: clampedLevel
  };
}
