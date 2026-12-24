import { lazy, Suspense, useEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { UpdateProvider } from './context/UpdateContext';
import { useMobileBackNavigation } from './hooks/useMobileBackNavigation';
import { SidebarAndNav } from './components/Sidebar';
import { ToastContainer } from './components/ToastContainer';
import { UpdateOverlay } from './components/UpdateOverlay';
import { DashboardView } from './views/DashboardView';

const loadTransactionsView = () => import('./views/TransactionsView').then((m) => ({ default: m.TransactionsView }));
const loadAccountsView = () => import('./views/AccountsView').then((m) => ({ default: m.AccountsView }));
const loadHealthView = () => import('./views/HealthView').then((m) => ({ default: m.HealthView }));
const loadDataCenterView = () => import('./views/DataCenterView').then((m) => ({ default: m.DataCenterView }));
const loadSettingsView = () => import('./views/SettingsView').then((m) => ({ default: m.SettingsView }));

const TransactionsView = lazy(loadTransactionsView);
const AccountsView = lazy(loadAccountsView);
const HealthView = lazy(loadHealthView);
const DataCenterView = lazy(loadDataCenterView);
const SettingsView = lazy(loadSettingsView);

const TicketDetailModal = lazy(() =>
  import('./components/TicketDetailModal').then((m) => ({ default: m.TicketDetailModal }))
);
const EntryModal = lazy(() => import('./components/EntryModal').then((m) => ({ default: m.EntryModal })));
const AccountModals = lazy(() => import('./components/AccountModal').then((m) => ({ default: m.AccountModals })));
const ScheduleModals = lazy(() => import('./components/ScheduleModals').then((m) => ({ default: m.ScheduleModals })));
const CsvImportModal = lazy(() => import('./components/CsvImportModal').then((m) => ({ default: m.CsvImportModal })));

function AppShell() {
  const {
    currentView,
    ticketDetail,
    entryModal,
    addAccountOpen,
    calibrateAccountTarget,
    planModal,
    subModal,
    loanModal,
    csvModal,
  } = useApp();
  useMobileBackNavigation();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 1024
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const onChange = (e: MediaQueryListEvent) => setSidebarCollapsed(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Warm the other 3 bottom-dock tabs during idle time after first paint so dock scrubbing stays instant
  useEffect(() => {
    const prefetch = () => {
      void loadTransactionsView();
      void loadHealthView();
      void loadAccountsView();
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(prefetch, { timeout: 1500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(prefetch, 600);
    return () => window.clearTimeout(timer);
  }, []);

  const hasAccountModal = addAccountOpen || calibrateAccountTarget !== null;
  const hasScheduleModal = planModal.open || subModal.open || loanModal.open;

  return (
    <div className="min-h-screen">
      <SidebarAndNav
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
      />

      <div
        className={`flex flex-col min-h-screen pb-24 desk:pb-16 transition-[padding] duration-200 ${
          sidebarCollapsed ? 'desk:pl-[72px]' : 'desk:pl-[232px]'
        }`}
      >
        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-10 pt-3 desk:pt-8 space-y-5">
          {currentView === 'dashboard' && <DashboardView />}
          {currentView !== 'dashboard' && (
            <Suspense fallback={<div className="min-h-[45vh]" />}>
              {currentView === 'transactions' && <TransactionsView />}
              {currentView === 'accounts' && <AccountsView />}
              {currentView === 'health' && <HealthView />}
              {currentView === 'data-center' && <DataCenterView />}
              {currentView === 'settings' && <SettingsView />}
            </Suspense>
          )}
        </main>
      </div>

      <Suspense fallback={null}>
        {ticketDetail !== null && <TicketDetailModal />}
        {entryModal.open && <EntryModal />}
        {hasAccountModal && <AccountModals />}
        {hasScheduleModal && <ScheduleModals />}
        {csvModal.open && <CsvImportModal />}
      </Suspense>
    </div>
  );
}

export function App() {
  return (
    <AppProvider>
      <UpdateProvider>
        <div id="app-wallpaper" />
        <div id="app-wallpaper-overlay" />
        <AppShell />
        <UpdateOverlay />
        <ToastContainer />
      </UpdateProvider>
    </AppProvider>
  );
}
