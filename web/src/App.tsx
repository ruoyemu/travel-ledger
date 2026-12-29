import { lazy, Suspense, useEffect, useState } from 'react';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { AppProvider, useApp } from './context/AppContext';
import { UpdateProvider, useUpdater } from './context/UpdateContext';
import { useMobileBackNavigation } from './hooks/useMobileBackNavigation';
import { SidebarAndNav } from './components/Sidebar';
import { ToastContainer } from './components/ToastContainer';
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
const UpdateOverlay = lazy(() => import('./components/UpdateOverlay').then((m) => ({ default: m.UpdateOverlay })));

function LazyUpdateOverlayHost() {
  const { modalOpen, pwaBannerVisible } = useUpdater();
  if (!modalOpen && !pwaBannerVisible) return null;
  return (
    <Suspense fallback={null}>
      <UpdateOverlay />
    </Suspense>
  );
}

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

  // Stagger-warm the other 3 bottom-dock tabs only after initial cold boot settles
  useEffect(() => {
    const timers: number[] = [];
    timers.push(window.setTimeout(() => void loadTransactionsView(), 3500));
    timers.push(window.setTimeout(() => void loadHealthView(), 3900));
    timers.push(window.setTimeout(() => void loadAccountsView(), 4300));
    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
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
        className={`flex flex-col min-h-screen pb-[calc(96px+var(--safe-bottom))] desk:pb-16 transition-[padding] duration-200 ${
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
    <AppErrorBoundary>
      <AppProvider>
        <UpdateProvider>
          <div id="app-wallpaper" />
          <div id="app-wallpaper-overlay" />
          <AppShell />
          <LazyUpdateOverlayHost />
          <ToastContainer />
        </UpdateProvider>
      </AppProvider>
    </AppErrorBoundary>
  );
}
