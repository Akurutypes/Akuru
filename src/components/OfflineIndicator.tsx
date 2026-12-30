import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-60 flex items-center gap-2 rounded-full bg-[#1a211c] text-[#f3f3ee] border border-[#f28e43]/70 px-3.5 py-2 text-[12px] font-semibold shadow-[0_10px_24px_rgba(0,0,0,0.32)]"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#f28e43] shrink-0" />
      <span>Offline — Singlish, drafts &amp; cached emojis ready</span>
    </div>
  );
};
