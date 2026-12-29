import { useEffect, useRef } from 'react';

interface ModalStackEntry {
  id: symbol;
  close: () => void;
  closeOnEscape: boolean;
}

let scrollLockCount = 0;
let previousBodyOverflow = '';
const modalStack: ModalStackEntry[] = [];
let keydownBound = false;

function handleGlobalKeyDown(e: KeyboardEvent) {
  if (e.key !== 'Escape') return;
  const top = modalStack[modalStack.length - 1];
  if (!top || !top.closeOnEscape) return;
  e.preventDefault();
  top.close();
}

function ensureKeydownListener() {
  if (!keydownBound && typeof window !== 'undefined') {
    window.addEventListener('keydown', handleGlobalKeyDown);
    keydownBound = true;
  }
}

function maybeReleaseKeydownListener() {
  if (keydownBound && modalStack.length === 0 && typeof window !== 'undefined') {
    window.removeEventListener('keydown', handleGlobalKeyDown);
    keydownBound = false;
  }
}

/**
 * Shared modal lifecycle hook:
 * - Reference-counted body scroll lock (safe for nested modals like TicketDetailModal -> EntryModal)
 * - Topmost-only Escape key dismissal
 */
export function useModalBehavior(
  open: boolean,
  onClose: () => void,
  opts?: { closeOnEscape?: boolean }
): void {
  const closeOnEscape = opts?.closeOnEscape ?? true;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;

    if (scrollLockCount === 0) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    scrollLockCount += 1;

    const entry: ModalStackEntry = {
      id: Symbol('modal'),
      close: () => onCloseRef.current(),
      closeOnEscape,
    };
    modalStack.push(entry);
    ensureKeydownListener();

    return () => {
      scrollLockCount = Math.max(0, scrollLockCount - 1);
      if (scrollLockCount === 0) {
        document.body.style.overflow = previousBodyOverflow;
      }
      const idx = modalStack.findIndex((m) => m.id === entry.id);
      if (idx >= 0) modalStack.splice(idx, 1);
      maybeReleaseKeydownListener();
    };
  }, [open, closeOnEscape]);
}
