import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Sparkles, Home, LogOut, ArrowLeft } from 'lucide-react';
import type { SudokuState } from './game/gameState';
import { 
  initializeGame, 
  executeAction 
} from './game/gameState';
import { getHint } from './game/hintEngine';
import { SSOLoginPanel } from './shared/auth/SSOLoginPanel';
import { authService } from './services/authService';
import { syncService } from './services/syncService';
import { isOnlineMode } from './services/api';
import { redirectToSSO, startSSOBackgroundCheck, getHubUrl, markLocalSignOut } from './shared/auth/sso-helper';
import { KBSAccountMenu } from './shared/auth/KBSAccountMenu';
import { HomeScreen } from './components/HomeScreen';
import { GameScreen } from './components/GameScreen';

// ─── App ───────────────────────────────────────────────────────────────────────

export const App: React.FC = () => {
  // Authentication states
  const [user, setUser] = useState<any | null>(null);
  const [playOnline, setPlayOnline] = useState(isOnlineMode());
  const [isGooglePolling, setIsGooglePolling] = useState(false);
  const [authError, setAuthError] = useState<string | undefined>(undefined);
  const [electronPollToken, setElectronPollToken] = useState<string | null>(null);

  // Game states
  const [activeMatch, setActiveMatch] = useState<SudokuState | null>(null);
  const [matches, setMatches] = useState<SudokuState[]>([]);
  const [isNoteMode, setIsNoteMode] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [currentScreen, setCurrentScreen] = useState<'home' | 'game'>('home');

  // Sticky number pad selection (no selected cell — number-first model)
  const [selectedNumber, setSelectedNumber] = useState<number | null>(null);

  // Error flash timer
  const errorFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Progressive hint state
  const [hintVisible, setHintVisible] = useState(false);
  const [hintMessage, setHintMessage] = useState('');
  const [hintHasMoreDetail, setHintHasMoreDetail] = useState(false);
  const [hintLevel, setHintLevel] = useState(0);
  const [hintTechniqueKey, setHintTechniqueKey] = useState<string | null>(null);

  // Initialize CSRF and check session on load
  useEffect(() => {
    const checkAuth = async () => {
      await authService.initCSRF();

      const isPackaged = window.location.protocol === 'file:' || 
                         window.location.hostname === '' ||
                         navigator.userAgent.toLowerCase().includes('electron');

      if (playOnline && !isPackaged) {
        startSSOBackgroundCheck({
          clientId: 'sudoku-neon',
          onSuccess: async () => {
            const loggedInUser = await authService.checkSession();
            if (loggedInUser) {
              setUser(loggedInUser);
              triggerSync(true);
            }
          }
        });

        const loggedInUser = await authService.checkSession();
        if (loggedInUser) {
          setUser(loggedInUser);
        }
      } else if (playOnline && isPackaged) {
        const loggedInUser = await authService.checkSession();
        if (loggedInUser) {
          setUser(loggedInUser);
        }
      }
    };

    checkAuth();
  }, [playOnline]);

  // Load matches from local storage cache on load
  useEffect(() => {
    const loadedMatches = syncService.getLocalMatches();
    setMatches(loadedMatches);
    
    const active = loadedMatches.find(m => m.status === 'in_progress');
    if (active) {
      setActiveMatch(active);
    } else if (loadedMatches.length > 0) {
      setActiveMatch(loadedMatches[0]);
    } else {
      const newMatch = initializeGame({ difficulty: 'medium' });
      syncService.saveLocalMatch(newMatch);
      setMatches([newMatch]);
      setActiveMatch(newMatch);
    }
  }, []);

  // Poll for authentication status if Electron helper requested Google SSO linkage
  useEffect(() => {
    if (!electronPollToken || !isGooglePolling) return;

    let intervalId = setInterval(async () => {
      try {
        const res = await authService.pollAuth(electronPollToken);
        if (res.status === 'success' && res.sessionId) {
          localStorage.setItem('sudoku_session_id', res.sessionId);
          clearInterval(intervalId);
          setIsGooglePolling(false);
          const loggedInUser = await authService.checkSession();
          if (loggedInUser) {
            setUser(loggedInUser);
            triggerSync(true);
          }
        } else if (res.status === 'error') {
          clearInterval(intervalId);
          setIsGooglePolling(false);
          setAuthError(res.error || 'Authentication error.');
        }
      } catch (e: any) {
        console.error('Failed to poll auth:', e);
      }
    }, 2000);

    return () => clearInterval(intervalId);
  }, [electronPollToken, isGooglePolling]);

  // Game Timer Interval
  useEffect(() => {
    if (!activeMatch || activeMatch.status !== 'in_progress' || isPaused) return;

    const timer = setInterval(() => {
      setActiveMatch(prev => {
        if (!prev) return null;
        const next = executeAction(prev, { type: 'tick_time' });
        syncService.saveLocalMatch(next);
        return next;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [activeMatch?.id, activeMatch?.status, isPaused]);

  // Keyboard Event Listeners
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!activeMatch || activeMatch.status !== 'in_progress' || isPaused) return;

      const key = e.key;

      // 1-9: select the number on the pad (toggle off if same)
      if (/^[1-9]$/.test(key)) {
        const value = parseInt(key, 10);
        setSelectedNumber(prev => prev === value ? null : value);
      }
      // Escape: deselect pad number
      else if (key === 'Escape') {
        setSelectedNumber(null);
      }
      // Toggle Candidates mode
      else if (key === 'n' || key === 'N') {
        setIsNoteMode(prev => !prev);
      }
      // Hint shortcut
      else if (key === 'h' || key === 'H') {
        handleHint();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeMatch, isPaused, selectedNumber]);

  // Cleanup error flash timer on unmount
  useEffect(() => {
    return () => {
      if (errorFlashTimerRef.current) clearTimeout(errorFlashTimerRef.current);
    };
  }, []);

  // ── Sync ──────────────────────────────────────────────────────────────────

  const triggerSync = async (silent = false) => {
    try {
      const result = await syncService.syncWithServer();
      if (result.success && result.matches) {
        setMatches(result.matches);
        if (activeMatch) {
          const syncedActive = result.matches.find(m => m.id === activeMatch.id);
          if (syncedActive) {
            setActiveMatch(syncedActive);
          }
        }
      } else if (!silent) {
        alert(result.error || 'Failed to sync matches.');
      }
    } catch (e: any) {
      if (!silent) {
        alert(e.message || 'Sync error.');
      }
    }
  };

  // ── Auth handlers ─────────────────────────────────────────────────────────

  const handleLoginClick = () => {
    const isPackaged = window.location.protocol === 'file:' || 
                       window.location.hostname === '' ||
                       navigator.userAgent.toLowerCase().includes('electron');

    if (isPackaged) {
      const token = 'tok_' + Math.random().toString(36).substring(2, 15) + '_' + Date.now().toString(36);
      setElectronPollToken(token);
      setIsGooglePolling(true);
      redirectToSSO('sudoku-neon', `source=electron&token=${token}`);
    } else {
      redirectToSSO('sudoku-neon');
    }
  };

  const handlePlayOfflineChange = (offline: boolean) => {
    setPlayOnline(!offline);
    localStorage.setItem('sudoku_play_online', offline ? 'false' : 'true');
    if (offline) {
      setUser(null);
    }
  };

  const handleLogout = async () => {
    await authService.logoutUser();
    markLocalSignOut('sudoku-neon');
    setUser(null);
  };

  // ── Core input logic ───────────────────────────────────────────────────────

  /**
   * Apply the currently selected number to cell (r, c).
   * Candidates mode: toggle the candidate.
   * Normal mode: if cell already has that number → clear it; else → place it.
   */
  const applyToCell = useCallback((r: number, c: number, num: number, match: SudokuState) => {
    if (match.initialGrid[r][c] !== 0) return; // locked clue

    if (isNoteMode) {
      const next = executeAction(match, { type: 'toggle_note', row: r, col: c, value: num });
      setActiveMatch(next);
      syncService.saveLocalMatch(next);
      setMatches(prev => prev.map(m => m.id === next.id ? next : m));
    } else {
      const currentVal = match.currentGrid[r][c];
      if (currentVal === num) {
        // Same number → clear
        const next = executeAction(match, { type: 'erase', row: r, col: c });
        setActiveMatch(next);
        syncService.saveLocalMatch(next);
        setMatches(prev => prev.map(m => m.id === next.id ? next : m));
      } else {
        // Place
        const next = executeAction(match, { type: 'set_number', row: r, col: c, value: num });
        setActiveMatch(next);
        syncService.saveLocalMatch(next);
        setMatches(prev => prev.map(m => m.id === next.id ? next : m));
        if (next.status === 'won') {
          syncService.reportStats(true, next.difficulty, next.timeSpent);
          triggerSync(true);
        }
      }
    }
  }, [isNoteMode]);

  /**
   * Number pad button clicked: toggle selection. No cell interaction here.
   */
  const handleNumberPadClick = useCallback((num: number) => {
    if (!activeMatch || activeMatch.status !== 'in_progress') return;
    setSelectedNumber(prev => prev === num ? null : num);
  }, [activeMatch]);

  /**
   * Cell clicked: if a number is selected on the pad, apply it immediately.
   */
  const handleCellClick = useCallback((r: number, c: number) => {
    if (!activeMatch || activeMatch.status !== 'in_progress') return;
    if (selectedNumber !== null) {
      applyToCell(r, c, selectedNumber, activeMatch);
    }
  }, [activeMatch, selectedNumber, applyToCell]);



  /**
   * Flash detectable errors for 2 seconds, then reset.
   */
  const handleErrorFlash = useCallback(() => {
    if (errorFlashTimerRef.current) clearTimeout(errorFlashTimerRef.current);
    setShowErrors(true);
    errorFlashTimerRef.current = setTimeout(() => {
      setShowErrors(false);
    }, 2000);
  }, []);

  /**
   * Progressive hint: each call increases detail level.
   * Pressing "More Detail" increments the level. Dismiss resets it.
   */
  const handleHint = useCallback(() => {
    if (!activeMatch) return;

    const nextLevel = hintVisible ? hintLevel + 1 : 0;
    const result = getHint(activeMatch.currentGrid, nextLevel, hintTechniqueKey);

    setHintMessage(result.message);
    setHintHasMoreDetail(result.hasMoreDetail);
    setHintLevel(result.level);
    setHintTechniqueKey(result.techniqueKey);
    setHintVisible(true);
  }, [activeMatch, hintVisible, hintLevel, hintTechniqueKey]);

  const handleHintMoreDetail = useCallback(() => {
    if (!activeMatch) return;
    const nextLevel = hintLevel + 1;
    const result = getHint(activeMatch.currentGrid, nextLevel, hintTechniqueKey);
    setHintMessage(result.message);
    setHintHasMoreDetail(result.hasMoreDetail);
    setHintLevel(result.level);
    setHintTechniqueKey(result.techniqueKey);
  }, [activeMatch, hintLevel, hintTechniqueKey]);

  const handleHintDismiss = useCallback(() => {
    setHintVisible(false);
    setHintLevel(0);
    setHintTechniqueKey(null);
  }, []);

  // ── Game management ────────────────────────────────────────────────────────

  const handleNewGame = (diff: 'easy' | 'medium' | 'hard' | 'expert') => {
    const newMatch = initializeGame({ difficulty: diff });
    syncService.saveLocalMatch(newMatch);
    
    setMatches(prev => [newMatch, ...prev]);
    setActiveMatch(newMatch);
    setSelectedNumber(null);
    setIsPaused(false);
    setHintVisible(false);
    setHintLevel(0);
    setHintTechniqueKey(null);
    setCurrentScreen('game');

    if (playOnline && user) {
      triggerSync(true);
    }
  };

  const handleLoadMatch = (match: SudokuState) => {
    setActiveMatch(match);
    setSelectedNumber(null);
    setIsPaused(false);
    setHintVisible(false);
    setCurrentScreen('game');
  };

  const handleDeleteMatch = (id: string) => {
    syncService.deleteLocalMatch(id);
    setMatches(prev => prev.filter(m => m.id !== id));
    
    if (activeMatch?.id === id) {
      const remaining = matches.filter(m => m.id !== id);
      if (remaining.length > 0) {
        setActiveMatch(remaining[0]);
      } else {
        handleNewGame('medium');
      }
    }
  };

  // ── Login wall ─────────────────────────────────────────────────────────────

  if (playOnline && !user) {
    return (
      <SSOLoginPanel
        title="SUDOKU NEON"
        subtitle="Matrix Logic Decryptor"
        authError={authError}
        isGooglePolling={isGooglePolling}
        playOnline={playOnline}
        onPlayOnlineChange={handlePlayOfflineChange}
        onLoginClick={handleLoginClick}
        onCancelGooglePoll={() => setIsGooglePolling(false)}
        themeColor="#00f0ff"
        icon={<Sparkles className="logo-icon" size={42} />}
      />
    );
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="app-container">
      {/* Interactive header */}
      <header className="app-header">
        <div className="logo-section" style={{ cursor: 'pointer' }} onClick={() => setCurrentScreen('home')}>
          <Sparkles className="logo-icon" size={24} />
          <h1 className="logo-title">SUDOKU NEON</h1>
        </div>

        <div className="header-actions">
          {currentScreen === 'home' ? (
            <>
              <button className="header-btn hub-btn" onClick={() => window.location.href = getHubUrl()}>
                <Home size={14} />
                <span>HUB DIRECTORY</span>
              </button>
              {playOnline && user ? (
                <KBSAccountMenu
                  clientId="sudoku-neon"
                  user={user}
                  onLocalLogout={handleLogout}
                  themeColor="#00f0ff"
                />
              ) : (
                <button className="header-btn" onClick={() => handlePlayOfflineChange(false)}>
                  <span>CONNECT ONLINE</span>
                </button>
              )}
            </>
          ) : (
            <button className="header-btn back-btn" onClick={() => setCurrentScreen('home')}>
              <ArrowLeft size={14} />
              <span>HOMEPAGE TERMINAL</span>
            </button>
          )}
        </div>
      </header>

      {/* Main App Screens */}
      {currentScreen === 'home' ? (
        <HomeScreen
          activeMatch={activeMatch}
          matches={matches}
          playOnline={playOnline}
          user={user}
          setCurrentScreen={setCurrentScreen}
          onNewGame={handleNewGame}
          onLoadMatch={handleLoadMatch}
          onDeleteMatch={handleDeleteMatch}
          triggerSync={triggerSync}
        />
      ) : (
        <GameScreen
          activeMatch={activeMatch}
          isNoteMode={isNoteMode}
          setIsNoteMode={setIsNoteMode}
          selectedNumber={selectedNumber}
          isPaused={isPaused}
          setIsPaused={setIsPaused}
          showErrors={showErrors}
          hintVisible={hintVisible}
          hintMessage={hintMessage}
          hintHasMoreDetail={hintHasMoreDetail}
          onCellClick={handleCellClick}
          onNumberPadClick={handleNumberPadClick}
          onErrorFlash={handleErrorFlash}
          onHint={handleHint}
          onHintMoreDetail={handleHintMoreDetail}
          onHintDismiss={handleHintDismiss}
          onNewGame={handleNewGame}
        />
      )}
    </div>
  );
};
export default App;
