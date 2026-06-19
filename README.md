# 🧩 Sudoku Neon: Decryption Core (Incubator ID #21)

Welcome to **Sudoku Neon**, a Zen Cyberpunk logic grid decryption module built for mobile and desktop systems. Decode the matrix parameters, resolve nodes in offline/online states, and backup your decryptions via the KBS Cloud SSO framework.

---

## 🕹️ Game Mechanics

### 1. Decryption Grid
* Renders a custom 9x9 matrix in HTML5 Canvas.
* Features sleek neon glowing boundaries and interactive mouse/touch listeners.
* Highlights neighbor cells in the same row, column, and 3x3 sub-matrix block to coordinate decryption pathways.

### 2. Core Play Loops
* Toggle note markings (pencil mode) to write cell candidates.
* Detect incorrect entries in real-time.
* Acquire hints when blocked on matrix codes.
* Support for four distinct modules: **Easy**, **Medium**, **Hard**, and **Expert**.

---

## 📡 Synchronization Framework

* **Standalone Offline Mode**: Play entirely offline without login credentials. Puzzles are cached locally in local storage.
* **Online Node Mode**: Connect to the centralized KBS Cloud authentication directory.
* **Bulk Syncer**: When online connection is established, the node compares local matches against the server-side SQLite backend (`/servers/sudoku-neon/sudoku-neon.db`). Latest modification timestamp (`updated_at`) wins conflict resolution, downloading new puzzles and uploading locally solved matrices.

---

## 🛠️ Stack & Script Reference

* **Core**: React, TypeScript, Vite, Vanilla CSS.
* **Backend**: Express + SQLite3.
* **Testing**: Vitest (Unit) and Playwright (E2E).
* **Wrappers**: Electron (Desktop) and Capacitor (Mobile).

### Execution Commands

```bash
# 1. Run local dev server (Express backend + Vite frontend)
npm run dev

# 2. Compile assets
npm run build

# 3. Execute unit tests
npm run test:unit

# 4. Execute E2E tests
npm run test:e2e

# 5. Run Electron desktop app in development
npm run electron:dev

# 6. Package Electron executable for Linux
npm run package:linux

# 7. Initialize Capacitor Android project
npm run android:init
npm run android:add

# 8. Sync web builds to Android Capacitor wrapper
npm run android:sync
```
