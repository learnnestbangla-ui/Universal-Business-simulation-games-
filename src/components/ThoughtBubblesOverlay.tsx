import React from 'react';
import type { FloatingGain, ProjectedBubble } from '../game/OfficeScene';
import { BubbleIcon } from './GameIcons';

interface Props {
  bubbles: ProjectedBubble[];
  gains: FloatingGain[];
  onClickBubble: (employeeId: string) => void;
}

export function ThoughtBubblesOverlay({ bubbles, gains, onClickBubble }: Props) {
  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* Floating real task completion income popups */}
      {gains.map((g) => (
        <div
          key={g.id}
          className="font-display tabular-nums absolute -translate-x-1/2 -translate-y-1/2 text-base font-bold text-[#16a34a] text-stroke-white sm:text-lg"
          style={{
            left: g.x,
            top: g.y,
            opacity: g.opacity,
          }}
        >
          {g.text}
        </div>
      ))}

      {/* Dynamic character thought / speech / request bubbles */}
      {bubbles.map((b) => {
        const cls =
          b.bubble.kind === 'request'
            ? 'thought-bubble-request'
            : b.bubble.kind === 'complaint'
            ? 'thought-bubble-complaint'
            : b.bubble.kind === 'speech'
            ? 'thought-bubble-chat'
            : 'thought-bubble-card';
        return (
          <button
            key={b.employeeId}
            type="button"
            onClick={() => onClickBubble(b.employeeId)}
            aria-label={`Character thought: ${b.bubble.text}`}
            className={`${cls} pointer-events-auto absolute flex -translate-x-1/2 -translate-y-full cursor-pointer items-center gap-1.5 rounded-2xl px-2.5 py-1.5 text-left transition-transform hover:scale-105 ${
              b.isSelected ? 'ring-2 ring-yellow-400' : ''
            }`}
            style={{
              left: b.x,
              top: b.y - 8,
              maxWidth: 165,
            }}
          >
            <BubbleIcon icon={b.bubble.icon} />
            <span className="text-[11px] font-extrabold leading-tight text-slate-800">
              {b.bubble.text}
            </span>
          </button>
        );
      })}
    </div>
  );
}
