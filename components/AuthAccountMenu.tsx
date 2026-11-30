import React, { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Cloud, LogOut, Loader2, Settings } from 'lucide-react';

interface AuthAccountMenuProps {
  user: User | null;
  authReady: boolean;
  isSyncing: boolean;
  savedPromptCount: number;
  onOpenAccountSettings: () => void;
  onSignOut: () => void;
}

export const AuthAccountMenu: React.FC<AuthAccountMenuProps> = ({
  user,
  authReady,
  isSyncing,
  savedPromptCount,
  onOpenAccountSettings,
  onSignOut,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Keep the header completely uncluttered when logged out; login lives inside Config
  if (!authReady || !user) {
    return null;
  }

  const displayName = user.displayName || user.email?.split('@')[0] || 'Account';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center transition-all duration-150 active:scale-[0.95] bg-white/85 hover:bg-white dark:bg-white/[0.08] dark:hover:bg-white/[0.14] backdrop-blur-xl border border-emerald-500/40 dark:border-emerald-400/35 shadow-sm cursor-pointer p-0.5"
        title={`Signed in as ${displayName} (${user.email || 'Cloud Sync Active'})`}
        aria-label="Signed-in account menu"
      >
        {user.photoURL ? (
          <img
            src={user.photoURL}
            alt={displayName}
            referrerPolicy="no-referrer"
            className="w-full h-full rounded-[9px] object-cover"
          />
        ) : (
          <span className="w-full h-full rounded-[9px] bg-blue-600 text-white text-[11px] font-black flex items-center justify-center">
            {initials || 'U'}
          </span>
        )}
        <span
          className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-slate-950 ${
            isSyncing ? 'bg-blue-500 animate-pulse' : 'bg-emerald-500'
          }`}
        />
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-2 w-64 bg-white/95 dark:bg-slate-900/95 backdrop-blur-3xl rounded-2xl shadow-[0_24px_60px_-10px_rgba(0,0,0,0.22)] dark:shadow-[0_28px_70px_-10px_rgba(0,0,0,0.8)] border border-slate-200/90 dark:border-white/[0.12] p-2 z-50 animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="px-3 py-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.06] mb-1.5">
            <div className="flex items-center gap-2.5">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-xl object-cover border border-slate-200 dark:border-white/15 shrink-0"
                />
              ) : (
                <span className="w-9 h-9 rounded-xl bg-blue-600 text-white text-xs font-black flex items-center justify-center shrink-0">
                  {initials || 'U'}
                </span>
              )}
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {displayName}
                </p>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                  {user.email}
                </p>
              </div>
            </div>
            <div className="mt-2.5 pt-2 border-t border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between text-[10px] font-semibold">
              <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                {isSyncing ? <Loader2 size={11} className="animate-spin" /> : <Cloud size={12} />}
                {isSyncing ? 'Syncing cloud...' : 'Cloud Sync Active'}
              </span>
              <span className="font-mono text-slate-600 dark:text-slate-300">
                {savedPromptCount} saved
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              onOpenAccountSettings();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[12px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <Settings size={14} className="shrink-0 text-blue-500" />
            <span>Account & Sync Settings</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              onSignOut();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[12px] font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
          >
            <LogOut size={14} className="shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      )}
    </div>
  );
};
