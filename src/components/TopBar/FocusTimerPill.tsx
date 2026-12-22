import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Pause, Play, RotateCcw, Timer } from 'lucide-react';

export interface FocusTimerState {
  phase: 'focus' | 'break';
  focusMins: number;
  breakMins: number;
  secondsLeft: number;
  running: boolean;
  finished: boolean;
}

export function createInitialFocusTimer(
  focusMins = 25,
  breakMins = 5
): FocusTimerState {
  return {
    phase: 'focus',
    focusMins,
    breakMins,
    secondsLeft: focusMins * 60,
    running: false,
    finished: false,
  };
}

function formatMMSS(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export const FocusTimerPill: React.FC<{
  state: FocusTimerState;
  onChangeState: React.Dispatch<React.SetStateAction<FocusTimerState>>;
  onNotify?: (message: string) => void;
}> = ({ state, onChangeState, onNotify }) => {
  const [open, setOpen] = useState(false);
  const [customMins, setCustomMins] = useState('30');
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!state.running) return;
    const id = window.setInterval(() => {
      onChangeState((prev) => {
        if (!prev.running) return prev;
        if (prev.secondsLeft <= 1) {
          const nextPhase = prev.phase === 'focus' ? 'break' : 'focus';
          const nextMins =
            nextPhase === 'focus' ? prev.focusMins : prev.breakMins;
          onNotify?.(
            prev.phase === 'focus'
              ? `Focus complete — ${prev.breakMins}m break!`
              : 'Break over — ready to focus!'
          );
          return {
            ...prev,
            phase: nextPhase,
            secondsLeft: nextMins * 60,
            running: false,
            finished: true,
          };
        }
        return { ...prev, secondsLeft: prev.secondsLeft - 1, finished: false };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [state.running, onChangeState, onNotify]);

  useEffect(() => {
    if (!open) return;
    const updatePos = () => {
      const btn = btnRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const width = 236;
      const left = Math.max(
        12,
        Math.min(rect.right - width, window.innerWidth - width - 12)
      );
      setPos({ top: rect.bottom + 6, left });
    };
    updatePos();

    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        popRef.current &&
        !popRef.current.contains(target) &&
        !(btnRef.current && btnRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', updatePos);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', updatePos);
    };
  }, [open]);

  const isStarted =
    state.running ||
    state.finished ||
    state.phase === 'break' ||
    state.secondsLeft !== state.focusMins * 60;

  const applyPreset = (focusMins: number, breakMins: number, autoStart = false) => {
    onChangeState({
      phase: 'focus',
      focusMins,
      breakMins,
      secondsLeft: focusMins * 60,
      running: autoStart,
      finished: false,
    });
  };

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        data-focus-timer-pill="true"
        onClick={() => setOpen((prev) => !prev)}
        title="Focus Timer (Pomodoro)"
        className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs transition ${
          state.running
            ? 'bg-accent/15 text-accent font-mono font-medium'
            : state.finished
            ? 'bg-[var(--notion-highlight-green)] text-[var(--notion-text-green)] font-mono font-medium nf-pulse-soft'
            : isStarted
            ? 'bg-hover text-textPrimary font-mono nf-pulse-soft'
            : 'text-textSecondary hover:text-textPrimary hover:bg-hover'
        }`}
      >
        <Timer className="w-3.5 h-3.5 shrink-0" />
        {isStarted && <span>{formatMMSS(state.secondsLeft)}</span>}
      </button>

      {open &&
        pos &&
        createPortal(
          <div
            ref={popRef}
            style={{ position: 'fixed', top: pos.top, left: pos.left, zIndex: 9999 }}
            className="no-print w-[236px] rounded-xl notion-popover p-3 space-y-3 text-xs text-textPrimary select-none"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider text-textMuted">
                {state.phase === 'focus' ? 'Focus session' : 'Break time'}
              </span>
              <span className="text-[10px] font-mono text-textMuted">
                {state.focusMins}/{state.breakMins}
              </span>
            </div>

            <div className="text-center font-mono text-3xl font-semibold tracking-tight py-1">
              {formatMMSS(state.secondsLeft)}
            </div>

            {/* Play / Pause / Reset */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onChangeState((prev) => ({
                    ...prev,
                    running: !prev.running,
                    finished: false,
                  }))
                }
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md bg-accent text-white font-medium hover:opacity-90 transition"
              >
                {state.running ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Start</span>
                  </>
                )}
              </button>
              <button
                type="button"
                title="Reset timer"
                onClick={() => applyPreset(state.focusMins, state.breakMins, false)}
                className="p-1.5 rounded-md border border-borderSubtle hover:bg-hover text-textSecondary hover:text-textPrimary transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Presets */}
            <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-borderSubtle">
              <button
                type="button"
                onClick={() => applyPreset(25, 5, true)}
                className="px-2 py-1 rounded bg-elevated hover:bg-hover border border-borderSubtle text-[11px] transition"
              >
                25 / 5 min
              </button>
              <button
                type="button"
                onClick={() => applyPreset(50, 10, true)}
                className="px-2 py-1 rounded bg-elevated hover:bg-hover border border-borderSubtle text-[11px] transition"
              >
                50 / 10 min
              </button>
            </div>

            {/* Custom Minutes */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const mins = Math.max(1, Math.min(180, Number(customMins) || 25));
                applyPreset(mins, Math.max(1, Math.round(mins / 5)), true);
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="number"
                min={1}
                max={180}
                value={customMins}
                onChange={(e) => setCustomMins(e.target.value)}
                aria-label="Custom focus minutes"
                className="flex-1 min-w-0 px-2 py-1 rounded bg-canvas border border-borderSubtle text-xs font-mono focus:outline-none focus:border-accent"
              />
              <button
                type="submit"
                className="px-2.5 py-1 rounded bg-hover hover:bg-active text-[11px] font-medium transition shrink-0"
              >
                Set
              </button>
            </form>
          </div>,
          document.body
        )}
    </>
  );
};
