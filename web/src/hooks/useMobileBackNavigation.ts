import { useEffect, useRef } from 'react';
import { useApp, type ViewName } from '../context/AppContext';
import { useUpdater } from '../context/UpdateContext';
import { isCapacitorNative } from '../utils/format';

declare global {
  interface Window {
    __travelLedgerHandleBack?: () => boolean;
  }
}

const PRIMARY_VIEWS: ReadonlySet<ViewName> = new Set([
  'dashboard',
  'transactions',
  'health',
  'accounts',
]);

/**
 * Intercepts Android hardware/gesture Back (via MainActivity bridge) and mobile browser popstate:
 * 1. Closes any open modal or ticket detail sheet first.
 * 2. When on any primary tab ('dashboard' | 'transactions' | 'health' | 'accounts') with no modals,
 *    returns false immediately so the app exits cleanly.
 * 3. When on a secondary page ('data-center' | 'settings'), pops back to the previous view (or 'dashboard').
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
  const { modalOpen: updateModalOpen } = useUpdater();

  const prevViewRef = useRef<ViewName>(currentView);
  const historyStackRef = useRef<ViewName[]>([]);
  const poppingRef = useRef(false);
  const hasTrapEntryRef = useRef(false);
  const ignoringProgrammaticBackRef = useRef(false);

  // Track transitions into secondary views; clear stack whenever returning to any primary tab
  useEffect(() => {
    const prev = prevViewRef.current;
    if (prev !== currentView) {
      if (poppingRef.current) {
        poppingRef.current = false;
      } else if (PRIMARY_VIEWS.has(currentView)) {
        historyStackRef.current = [];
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
    updateModalOpen ||
    csvModal.open ||
    entryModal.open ||
    planModal.open ||
    subModal.open ||
    loanModal.open ||
    addAccountOpen ||
    calibrateAccountTarget !== null ||
    ticketDetail !== null;

  const hasOpenModalRef = useRef(hasOpenModal);
  hasOpenModalRef.current = hasOpenModal;

  const handleBackRef = useRef<() => boolean>(() => false);

  handleBackRef.current = () => {
    if (typeof window.__travelLedgerCloseUpdateModal === 'function' && window.__travelLedgerCloseUpdateModal()) {
      return true;
    }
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

    // Any primary home tab with no open modals -> allow native app exit immediately
    if (PRIMARY_VIEWS.has(currentView)) {
      return false;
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

    poppingRef.current = true;
    setCurrentView('dashboard');
    window.scrollTo({ top: 0, behavior: 'auto' });
    return true;
  };

  // Expose synchronous bridge for Android MainActivity OnBackPressedCallback
  useEffect(() => {
    window.__travelLedgerHandleBack = () => handleBackRef.current();
    return () => {
      delete window.__travelLedgerHandleBack;
    };
  }, []);

  // PWA / mobile browser popstate guard when inside a secondary view or modal
  const isAtRoot = PRIMARY_VIEWS.has(currentView) && !hasOpenModal;

  useEffect(() => {
    if (isCapacitorNative()) return;
    if (!isAtRoot && !hasTrapEntryRef.current) {
      try {
        window.history.pushState({ travelLedgerGuard: true }, '');
        hasTrapEntryRef.current = true;
      } catch {
        // ignore
      }
    } else if (isAtRoot && hasTrapEntryRef.current) {
      hasTrapEntryRef.current = false;
      try {
        if (window.history.state?.travelLedgerGuard) {
          ignoringProgrammaticBackRef.current = true;
          window.history.back();
        }
      } catch {
        ignoringProgrammaticBackRef.current = false;
      }
    }
  }, [isAtRoot]);

  useEffect(() => {
    if (isCapacitorNative()) return;
    const onPopState = () => {
      if (ignoringProgrammaticBackRef.current) {
        ignoringProgrammaticBackRef.current = false;
        hasTrapEntryRef.current = false;
        return;
      }
      hasTrapEntryRef.current = false;
      const handled = handleBackRef.current();
      if (handled) {
        window.setTimeout(() => {
          const stillAway = !PRIMARY_VIEWS.has(prevViewRef.current) || hasOpenModalRef.current;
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
