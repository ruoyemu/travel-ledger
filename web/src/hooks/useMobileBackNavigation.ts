import { useEffect, useRef } from 'react';
import { useApp, type ViewName } from '../context/AppContext';

declare global {
  interface Window {
    __travelLedgerHandleBack?: () => boolean;
  }
}

const isCapacitorNative = () =>
  typeof window !== 'undefined' &&
  Boolean(
    (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
  );

/**
 * Intercepts Android hardware/gesture Back (via MainActivity bridge) and mobile browser popstate:
 * 1. Closes any open modal or ticket detail sheet first.
 * 2. Pops back to the previous visited view in the navigation stack.
 * 3. Falls back to the main home view ('dashboard') if not already on it.
 * 4. Returns false ONLY when on the main home view with no open modals, allowing the app to exit.
 */
export function useMobileBackNavigation() {
  const {
    currentView,
    setCurrentView,
    csvModal,
    closeCsvModal,
    entryModal,
    closeEntryModal,
    planModal,
    closePlanModal,
    subModal,
    closeSubModal,
    loanModal,
    closeLoanModal,
    addAccountOpen,
    setAddAccountOpen,
    calibrateAccountTarget,
    setCalibrateAccountTarget,
    ticketDetail,
    closeTicketDetail,
  } = useApp();

  const prevViewRef = useRef<ViewName>(currentView);
  const historyStackRef = useRef<ViewName[]>([]);
  const poppingRef = useRef(false);
  const hasTrapEntryRef = useRef(false);

  // Track view transitions into a bounded navigation stack
  useEffect(() => {
    const prev = prevViewRef.current;
    if (prev !== currentView) {
      if (poppingRef.current) {
        poppingRef.current = false;
      } else {
        const stack = historyStackRef.current;
        if (stack[stack.length - 1] !== prev) {
          stack.push(prev);
          if (stack.length > 24) stack.shift();
        }
      }
      prevViewRef.current = currentView;
    }
  }, [currentView]);

  const hasOpenModal =
    csvModal.open ||
    entryModal.open ||
    planModal.open ||
    subModal.open ||
    loanModal.open ||
    addAccountOpen ||
    calibrateAccountTarget !== null ||
    ticketDetail !== null;

  const handleBackRef = useRef<() => boolean>(() => false);

  handleBackRef.current = () => {
    if (csvModal.open) {
      closeCsvModal();
      return true;
    }
    if (entryModal.open) {
      closeEntryModal();
      return true;
    }
    if (planModal.open) {
      closePlanModal();
      return true;
    }
    if (subModal.open) {
      closeSubModal();
      return true;
    }
    if (loanModal.open) {
      closeLoanModal();
      return true;
    }
    if (addAccountOpen) {
      setAddAccountOpen(false);
      return true;
    }
    if (calibrateAccountTarget !== null) {
      setCalibrateAccountTarget(null);
      return true;
    }
    if (ticketDetail !== null) {
      closeTicketDetail();
      return true;
    }

    const stack = historyStackRef.current;
    while (stack.length > 0) {
      const target = stack.pop()!;
      if (target !== currentView) {
        poppingRef.current = true;
        setCurrentView(target);
        window.scrollTo({ top: 0, behavior: 'auto' });
        return true;
      }
    }

    if (currentView !== 'dashboard') {
      poppingRef.current = true;
      setCurrentView('dashboard');
      window.scrollTo({ top: 0, behavior: 'auto' });
      return true;
    }

    // Already on main home view with no open modals -> allow native app exit
    return false;
  };

  // Expose synchronous bridge for Android MainActivity OnBackPressedCallback
  useEffect(() => {
    window.__travelLedgerHandleBack = () => handleBackRef.current();
    return () => {
      delete window.__travelLedgerHandleBack;
    };
  }, []);

  // PWA / mobile browser popstate guard when away from root home screen
  const isAtRoot = currentView === 'dashboard' && !hasOpenModal;

  useEffect(() => {
    if (isCapacitorNative()) return;
    if (!isAtRoot && !hasTrapEntryRef.current) {
      try {
        window.history.pushState({ travelLedgerGuard: true }, '');
        hasTrapEntryRef.current = true;
      } catch {
        // ignore
      }
    }
  }, [isAtRoot]);

  useEffect(() => {
    if (isCapacitorNative()) return;
    const onPopState = () => {
      hasTrapEntryRef.current = false;
      const handled = handleBackRef.current();
      if (handled) {
        window.setTimeout(() => {
          // Re-arm guard if still inside a sub-view or modal after handling one back step
          const stillAway =
            prevViewRef.current !== 'dashboard' || historyStackRef.current.length > 0;
          if (stillAway && !hasTrapEntryRef.current) {
            try {
              window.history.pushState({ travelLedgerGuard: true }, '');
              hasTrapEntryRef.current = true;
            } catch {
              // ignore
            }
          }
        }, 0);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
}
