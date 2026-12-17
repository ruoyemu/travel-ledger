import { useEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { useMobileBackNavigation } from './hooks/useMobileBackNavigation';
import { SidebarAndNav } from './components/Sidebar';
import { EntryModal } from './components/EntryModal';
import { AccountModals } from './components/AccountModal';
import { ScheduleModals } from './components/ScheduleModals';
import { CsvImportModal } from './components/CsvImportModal';
import { TicketDetailModal } from './components/TicketDetailModal';
import { ToastContainer } from './components/ToastContainer';
import { DashboardView } from './views/DashboardView';
import { TransactionsView } from './views/TransactionsView';
import { AccountsView } from './views/AccountsView';
import { HealthView } from './views/HealthView';
import { DataCenterView } from './views/DataCenterView';
import { SettingsView } from './views/SettingsView';

function AppShell() {
  const { currentView } = useApp();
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
          {currentView === 'transactions' && <TransactionsView />}
          {currentView === 'accounts' && <AccountsView />}
          {currentView === 'health' && <HealthView />}
          {currentView === 'data-center' && <DataCenterView />}
          {currentView === 'settings' && <SettingsView />}
        </main>
      </div>

      <TicketDetailModal />
      <EntryModal />
      <AccountModals />
      <ScheduleModals />
      <CsvImportModal />
    </div>
  );
}

export function App() {
  return (
    <AppProvider>
      <div id="app-wallpaper" />
      <div id="app-wallpaper-overlay" />
      <AppShell />
      <ToastContainer />
    </AppProvider>
  );
}
