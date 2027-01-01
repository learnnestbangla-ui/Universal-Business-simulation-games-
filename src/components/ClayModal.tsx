import React from 'react';
import { X } from 'lucide-react';

interface ClayModalProps {
  title: string;
  subtitle?: string;
  headerAccent?: 'blue' | 'purple' | 'gold' | 'green';
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
}

const headerBg = {
  blue: 'from-[#3b82f6] to-[#1d4ed8]',
  purple: 'from-[#8b5cf6] to-[#6d28d9]',
  gold: 'from-[#fbbf24] to-[#d97706]',
  green: 'from-[#4ade80] to-[#16a34a]',
};

export function ClayModal({
  title,
  subtitle,
  headerAccent = 'blue',
  onClose,
  children,
  maxWidthClass = 'max-w-2xl',
}: ClayModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/55 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid="clay-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`clay-panel flex max-h-[88vh] w-full ${maxWidthClass} flex-col overflow-hidden rounded-[26px]`}>
        {/* Glossy rounded header */}
        <div className={`relative flex items-center justify-between bg-gradient-to-b ${headerBg[headerAccent]} px-5 py-3.5 text-white border-b-4 border-white/60`}>
          <div className="min-w-0 pr-3">
            <h2 className="font-display truncate text-xl font-bold tracking-wide sm:text-2xl text-stroke-blue">
              {title}
            </h2>
            {subtitle && (
              <p className="truncate text-xs font-bold text-blue-50/95">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="clay-btn-red flex h-10 w-10 shrink-0 items-center justify-center rounded-xl cursor-pointer"
          >
            <X className="h-5 w-5 stroke-[3]" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="ube-scroll flex-1 overflow-y-auto p-4 sm:p-5" data-testid="clay-modal-body">
          <div data-testid="clay-modal-content" data-modal-title={title}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
