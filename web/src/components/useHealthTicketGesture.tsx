import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { LoanItem, PlannedExpenseItem, SubscriptionItem } from '../../../shared/types';

export type UnifiedHealthEntry =
  | { kind: 'plan'; id: string; date: string; title: string; color: string; badge: string; data: PlannedExpenseItem }
  | { kind: 'sub'; id: string; date: string; title: string; color: string; badge: string; data: SubscriptionItem }
  | { kind: 'loan'; id: string; date: string; title: string; color: string; badge: string; data: LoanItem };

export const HEALTH_ENTRY_COLORS = {
  plan: '#d97706',
  sub: '#6366f1',
  lend: '#059669',
  borrow: '#e11d48',
};

export const TEAR_COMPLETE_PX = 90;
export const REATTACH_THRESHOLD_PX = 34;
export const REATTACH_MAX_PX = 56;
export const DISCARD_THRESHOLD_PX = 56;
export const DISCARD_MAX_PX = 104;

export function TornStampHalf({ side }: { side: 'left' | 'right' }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute top-1/2 z-20 w-[50px] h-[50px] sm:w-[64px] sm:h-[64px] stamp-slam select-none ${
        side === 'left' ? '-right-[25px] sm:-right-[32px]' : '-left-[25px] sm:-left-[32px]'
      }`}
    >
      <div className="w-full h-full rounded-full border-[2px] sm:border-[2.5px] border-[#c53030] p-[2px] sm:p-[2.5px] shadow-[inset_0_0_0_1px_rgba(197,48,48,0.2)] bg-[#c53030]/[0.07]">
        <div className="w-full h-full rounded-full border border-[#c53030]/85 flex flex-col items-center justify-center">
          <span className="text-[5.5px] sm:text-[7px] font-bold tracking-[0.22em] text-[#c53030]/80 leading-none mb-0.5">
            ★ ★
          </span>
          <span className="font-serif-display text-[13px] sm:text-[17px] font-black tracking-[0.12em] text-[#c53030] leading-none pl-[0.12em]">
            完成
          </span>
          <span className="text-[5px] sm:text-[6px] font-mono font-bold tracking-widest text-[#c53030]/75 leading-none mt-0.5">
            DONE
          </span>
        </div>
      </div>
    </div>
  );
}

export function useHealthTicketGesture({
  isCompleted,
  canTear,
  canReattach,
  onPrimaryAction,
  onSoftDelete,
}: {
  isCompleted: boolean;
  canTear: boolean;
  canReattach: boolean;
  onPrimaryAction: (() => void) | null;
  onSoftDelete: () => void;
}) {
  const [dragDist, setDragDist] = useState(0);
  const [dragMode, setDragMode] = useState<'tear' | 'reattach' | 'discard' | null>(null);
  const [touchArmed, setTouchArmed] = useState(false);
  const stubElRef = useRef<HTMLDivElement | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const dragRef = useRef<{
    active: boolean;
    armed: boolean;
    mode: 'tear' | 'reattach' | 'discard' | null;
    pointerId: number;
    startX: number;
    startY: number;
    curDist: number;
  }>({
    active: false,
    armed: false,
    mode: null,
    pointerId: -1,
    startX: 0,
    startY: 0,
    curDist: 0,
  });

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  useEffect(() => {
    const el = stubElRef.current;
    if (!el) return;
    const onTouchMove = (ev: TouchEvent) => {
      if (dragRef.current.active && dragRef.current.armed) {
        ev.preventDefault();
      }
    };
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => {
      clearHoldTimer();
      el.removeEventListener('touchmove', onTouchMove);
    };
  }, []);

  const handleStubPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, a')) return;
    clearHoldTimer();
    const isTouch = e.pointerType === 'touch';
    const stubEl = e.currentTarget;
    if (!isTouch) {
      try {
        stubEl.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    dragRef.current = {
      active: true,
      armed: !isTouch,
      mode: null,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      curDist: 0,
    };
    setTouchArmed(false);
    setDragMode(null);
    setDragDist(0);

    if (isTouch) {
      const pid = e.pointerId;
      holdTimerRef.current = window.setTimeout(() => {
        holdTimerRef.current = null;
        const st = dragRef.current;
        if (!st.active || st.pointerId !== pid) return;
        st.armed = true;
        setTouchArmed(true);
        navigator.vibrate?.(12);
        try {
          stubEl.setPointerCapture(pid);
        } catch {
          // ignore
        }
      }, 280);
    }
  };

  const handleStubPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;
    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;

    if (!state.armed) {
      if (canReattach && dx < -12 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        clearHoldTimer();
        state.armed = true;
        state.mode = 'reattach';
        setDragMode('reattach');
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      } else if (Math.hypot(dx, dy) > 8) {
        clearHoldTimer();
        state.active = false;
        state.pointerId = -1;
        return;
      } else {
        return;
      }
    }

    if (!state.mode) {
      if (Math.hypot(dx, dy) < 6) return;
      if (!isCompleted) {
        if (dy > 0 && canTear) state.mode = 'tear';
        else if (dy < 0) state.mode = 'discard';
        else return;
      } else if (canReattach && dx < 0 && Math.abs(dx) >= Math.abs(dy)) {
        state.mode = 'reattach';
      } else if (dy < 0) {
        state.mode = 'discard';
      } else {
        return;
      }
      setDragMode(state.mode);
    }

    if (state.mode === 'tear') {
      const dist = Math.max(0, Math.min(TEAR_COMPLETE_PX, dy));
      state.curDist = dist;
      setDragDist(dist);
      if (dist >= TEAR_COMPLETE_PX && onPrimaryAction) {
        clearHoldTimer();
        state.active = false;
        state.armed = false;
        state.mode = null;
        state.pointerId = -1;
        state.curDist = 0;
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // ignore
        }
        suppressClickRef.current = true;
        setTimeout(() => {
          suppressClickRef.current = false;
        }, 80);
        setTouchArmed(false);
        setDragMode(null);
        setDragDist(0);
        onPrimaryAction();
      }
    } else if (state.mode === 'reattach') {
      const dist = Math.max(0, Math.min(REATTACH_MAX_PX, -dx));
      state.curDist = dist;
      setDragDist(dist);
    } else if (state.mode === 'discard') {
      const dist = Math.max(0, Math.min(DISCARD_MAX_PX, -dy));
      state.curDist = dist;
      setDragDist(dist);
    }
  };

  const handleStubPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    clearHoldTimer();
    const state = dragRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;
    const mode = state.mode;
    const finalDist = state.curDist;
    const wasArmed = state.armed;
    state.active = false;
    state.armed = false;
    state.mode = null;
    state.pointerId = -1;
    state.curDist = 0;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    setTouchArmed(false);
    setDragMode(null);
    setDragDist(0);
    if (mode !== null || (e.pointerType === 'touch' && wasArmed)) {
      suppressClickRef.current = true;
      setTimeout(() => {
        suppressClickRef.current = false;
      }, 80);
    }
    if (wasArmed && mode === 'tear' && finalDist >= TEAR_COMPLETE_PX && onPrimaryAction) {
      onPrimaryAction();
    } else if (wasArmed && mode === 'reattach' && finalDist >= REATTACH_THRESHOLD_PX && onPrimaryAction) {
      onPrimaryAction();
    } else if (wasArmed && mode === 'discard' && finalDist >= DISCARD_THRESHOLD_PX) {
      onSoftDelete();
    }
  };

  return {
    stubElRef,
    suppressClickRef,
    dragDist,
    dragMode,
    touchArmed,
    handleStubPointerDown,
    handleStubPointerMove,
    handleStubPointerEnd,
  };
}
