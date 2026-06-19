import React from 'react';
import { X, ChevronRight } from 'lucide-react';

export interface HintToastProps {
  message: string;
  hasMoreDetail: boolean;
  onMoreDetail: () => void;
  onDismiss: () => void;
}

export const HintToast: React.FC<HintToastProps> = ({ message, hasMoreDetail, onMoreDetail, onDismiss }) => {
  // Parse markdown-style **bold** into JSX
  const renderMessage = (text: string) => {
    const parts = text.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={i} style={{ color: 'var(--neon-cyan)', fontWeight: 'bold' }}>{part.slice(2, -2)}</strong>;
      }
      return <span key={i}>{part}</span>;
    });
  };

  return (
    <div className="hint-toast">
      <button className="hint-toast-close" onClick={onDismiss} title="Dismiss hint">
        <X size={14} />
      </button>
      <div className="hint-toast-label">HINT</div>
      <p className="hint-toast-message">{renderMessage(message)}</p>
      <div className="hint-toast-actions">
        {hasMoreDetail && (
          <button className="hint-more-btn" onClick={onMoreDetail}>
            <ChevronRight size={14} />
            MORE DETAIL
          </button>
        )}
        <button className="hint-dismiss-btn" onClick={onDismiss}>
          DISMISS
        </button>
      </div>
    </div>
  );
};
