import React, { useState } from 'react';
import { RefreshCw, Database, CloudOff, Trash2, Calendar, Clock } from 'lucide-react';
import type { SudokuState } from '../game/gameState';

interface SyncManagerProps {
  isOnline: boolean;
  username: string | null;
  matches: SudokuState[];
  onSync: () => Promise<void>;
  onLoadMatch: (match: SudokuState) => void;
  onDeleteMatch: (id: string) => void;
}

export const SyncManager: React.FC<SyncManagerProps> = ({
  isOnline,
  username,
  matches,
  onSync,
  onLoadMatch,
  onDeleteMatch
}) => {
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const handleSyncClick = async () => {
    setSyncing(true);
    setSyncError(null);
    try {
      await onSync();
    } catch (e: any) {
      setSyncError(e.message || 'Synchronization failed.');
    } finally {
      setSyncing(false);
    }
  };

  const getProgressPercent = (match: SudokuState) => {
    let emptyInitial = 0;
    let filledPlayer = 0;
    
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (match.initialGrid[r][c] === 0) {
          emptyInitial++;
          if (match.currentGrid[r][c] !== 0) {
            filledPlayer++;
          }
        }
      }
    }
    
    if (emptyInitial === 0) return 100;
    return Math.round((filledPlayer / emptyInitial) * 100);
  };

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const formatDate = (isoString: string) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch (e) {
      return 'Unknown';
    }
  };

  return (
    <div className="sync-manager-panel">
      {/* Node Status Banner */}
      <div className={`status-banner ${isOnline ? 'online' : 'offline'}`}>
        <div className="status-indicator" />
        <div className="status-info">
          <div className="status-label">
            {isOnline ? 'SECURE NODE CONNECTED' : 'STANDALONE OFFLINE RUNTIME'}
          </div>
          <div className="status-user">
            {isOnline ? `Operator: ${username || 'guest@sso'}` : 'Guest Session (Local Cache)'}
          </div>
        </div>
        
        {isOnline && (
          <button 
            className={`sync-trigger-btn ${syncing ? 'syncing' : ''}`}
            onClick={handleSyncClick}
            disabled={syncing}
          >
            <RefreshCw size={16} className="sync-icon" />
            <span>{syncing ? 'SYNCING...' : 'SYNC ALL'}</span>
          </button>
        )}
      </div>

      {syncError && <div className="sync-err">[ALERT] {syncError}</div>}

      {/* Matches Grid List */}
      <div className="matches-section">
        <h3 className="section-title">
          <Database size={16} className="title-icon" />
          <span>ACTIVE DECRYPTIONS (SAVED PUZZLES)</span>
        </h3>

        {matches.length === 0 ? (
          <div className="empty-matches">
            <CloudOff size={32} className="empty-icon" />
            <p>No active decryptions found. Spin up a new matrix to begin.</p>
          </div>
        ) : (
          <div className="matches-list">
            {matches.map(match => {
              const progress = getProgressPercent(match);
              return (
                <div key={match.id} className={`match-card ${match.status === 'won' ? 'completed' : ''}`}>
                  <div className="match-header">
                    <span className={`difficulty-badge ${match.difficulty}`}>
                      {match.difficulty.toUpperCase()}
                    </span>
                    <span className="match-status-text">
                      {match.status === 'won' ? 'CLEARED' : `${progress}% COMPLETE`}
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div className="progress-bar-container">
                    <div className="progress-bar-fill" style={{ width: `${progress}%` }} />
                  </div>

                  <div className="match-details">
                    <div className="detail-item">
                      <Clock size={12} className="item-icon" />
                      <span>{formatTime(match.timeSpent)} elapsed</span>
                    </div>
                    <div className="detail-item">
                      <Calendar size={12} className="item-icon" />
                      <span>{formatDate(match.updatedAt)}</span>
                    </div>
                  </div>

                  <div className="match-actions">
                    <button 
                      onClick={() => onLoadMatch(match)}
                      className="load-match-btn"
                    >
                      INITIALIZE DECIPHER
                    </button>
                    <button 
                      onClick={() => onDeleteMatch(match.id)}
                      className="delete-match-btn"
                      title="Purge Match Data"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
export default SyncManager;
