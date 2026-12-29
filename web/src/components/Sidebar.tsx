import { startTransition, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  Archive,
  Briefcase,
  CalendarClock,
  Compass,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  ScanLine,
  Settings,
  Ticket,
} from 'lucide-react';
import { useApp, type ViewName } from '../context/AppContext';
import { useUpdater } from '../context/UpdateContext';

/** Bespoke Astral Star Emblem (星辰图标) for 「旅费账簿」 */
function StarlightEmblem({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      {/* Subtle tilted astral orbit */}
      <ellipse
        cx="16"
        cy="16"
        rx="12.5"
        ry="5.2"
        transform="rotate(-28 16 16)"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeOpacity="0.45"
      />
      {/* Main luminous 4-point North Star */}
      <path
        d="M16 4.2 L18.45 13.55 L27.8 16 L18.45 18.45 L16 27.8 L13.55 18.45 L4.2 16 L13.55 13.55 Z"
        fill="currentColor"
      />
      {/* Companion twin starlight sparks */}
      <path
        d="M24.6 6.2 L25.25 8.15 L27.2 8.8 L25.25 9.45 L24.6 11.4 L23.95 9.45 L22 8.8 L23.95 8.15 Z"
        fill="currentColor"
        fillOpacity="0.88"
      />
      <circle cx="8.2" cy="23.4" r="1.25" fill="currentColor" fillOpacity="0.72" />
    </svg>
  );
}

export function SidebarAndNav({
  collapsed,
  onToggleCollapse,
}: {
  collapsed: boolean;
  onToggleCollapse: () => void;
}) {
  const {
    currentView,
    setCurrentView,
    transactions,
    plannedExpenses,
    healthAlerts,
    mcpPendingActions,
    openEntryModal,
  } = useApp();
  const { hasUpdate } = useUpdater();

  const handleNavClick = (view: ViewName) => {
    if (currentView === view) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setCurrentView(view);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const pendingPlansCount = plannedExpenses.filter((p) => !p.done).length;

  const primaryNav: Array<{
    id: ViewName;
    label: string;
    icon: typeof Compass;
    badge?: number;
  }> = [
    { id: 'dashboard', label: '行迹', icon: Compass },
    { id: 'transactions', label: '票夹', icon: Ticket, badge: transactions.length },
    { id: 'health', label: '行程', icon: CalendarClock, badge: pendingPlansCount > 0 ? pendingPlansCount : undefined },
    { id: 'accounts', label: '行囊', icon: Briefcase },
  ];

  const mobileDockRef = useRef<HTMLElement | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const dockSwipeRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    moved: boolean;
    lastProgress: number;
    lastIdx: number;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    moved: false,
    lastProgress: 0,
    lastIdx: -1,
  });
  const suppressDockClickRef = useRef(false);
  const [isScrubbingDock, setIsScrubbingDock] = useState(false);
  const [scrubIdx, setScrubIdx] = useState<number | null>(null);

  const activePrimaryIdx = primaryNav.findIndex((item) => item.id === currentView);
  const pillProgress = isScrubbingDock ? dockSwipeRef.current.lastProgress : activePrimaryIdx;
  const highlightedDockIdx = isScrubbingDock && scrubIdx !== null ? scrubIdx : activePrimaryIdx;

  const computeContinuousDockProgress = (clientX: number): number => {
    const rect = mobileDockRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 12) return Math.max(0, activePrimaryIdx);
    const innerWidth = rect.width - 12;
    const slotW = innerWidth / primaryNav.length;
    const raw = (clientX - rect.left - 6 - slotW / 2) / slotW;
    return Math.max(0, Math.min(primaryNav.length - 1, raw));
  };

  const switchDockModuleLive = (targetIdx: number) => {
    const target = primaryNav[targetIdx];
    if (!target) return;
    setScrubIdx(targetIdx);
    startTransition(() => {
      setCurrentView(target.id);
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(6);
      } catch {
        // ignore unsupported haptics
      }
    }
  };

  const handleDockPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    const initialProgress = activePrimaryIdx >= 0 ? activePrimaryIdx : computeContinuousDockProgress(e.clientX);
    dockSwipeRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      moved: false,
      lastProgress: initialProgress,
      lastIdx: activePrimaryIdx,
    };
  };

  const handleDockPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const st = dockSwipeRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    if (!st.moved && Math.abs(e.clientX - st.startX) < 6) return;

    const nextProgress = computeContinuousDockProgress(e.clientX);
    st.lastProgress = nextProgress;

    if (!st.moved) {
      st.moved = true;
      setIsScrubbingDock(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }

    // Update sliding pill directly on GPU layer for stutter-free tracking
    if (pillRef.current) {
      pillRef.current.style.transform = `translate3d(${nextProgress * 100}%, 0, 0)`;
    }

    // Immediately switch view as the slider enters another module
    const targetIdx = Math.max(0, Math.min(primaryNav.length - 1, Math.round(nextProgress)));
    if (targetIdx !== st.lastIdx) {
      st.lastIdx = targetIdx;
      switchDockModuleLive(targetIdx);
    }
  };

  const handleDockPointerEnd = (e: ReactPointerEvent<HTMLElement>) => {
    const st = dockSwipeRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    const hadMoved = st.moved;
    const finalProgress = st.lastProgress;
    st.active = false;
    st.moved = false;
    st.pointerId = -1;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    setIsScrubbingDock(false);
    setScrubIdx(null);
    if (hadMoved) {
      const targetIdx = Math.max(0, Math.min(primaryNav.length - 1, Math.round(finalProgress)));
      const target = primaryNav[targetIdx];
      if (target && target.id !== currentView) {
        setCurrentView(target.id);
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
      suppressDockClickRef.current = true;
      window.setTimeout(() => {
        suppressDockClickRef.current = false;
      }, 80);
    }
  };

  return (
    <>
      {/* ==================== DESKTOP FIXED COLLAPSIBLE SIDEBAR (>= 680px) ==================== */}
      <aside
        className={`hidden desk:flex desk:flex-col desk:fixed desk:inset-y-0 desk:left-0 h-screen glass-sidebar z-30 transition-[width] duration-200 ${
          collapsed ? 'w-[72px] px-2.5 py-5 items-center' : 'w-[232px] px-4 pt-6 pb-4'
        }`}
      >
        {/* Brand Row */}
        <div className={`flex items-center justify-between gap-2 shrink-0 ${collapsed ? 'flex-col gap-3' : 'w-full'}`}>
          <button
            type="button"
            onClick={() => handleNavClick('dashboard')}
            className="flex items-center gap-3 min-w-0 text-left group"
          >
            <div
              className="w-10 h-10 rounded-[12px] text-[#f9ebd0] flex items-center justify-center shrink-0 shadow-sm ring-1 ring-white/10"
              style={{ background: 'linear-gradient(140deg, #1d1a29 0%, #302847 100%)' }}
            >
              <StarlightEmblem className="w-[22px] h-[22px] transition-transform duration-300 group-hover:rotate-12" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="font-serif-display font-bold text-[16px] tracking-tight text-main leading-tight">
                  旅费账簿
                </div>
                <div className="text-[11px] text-dim truncate mt-0.5">星海随行账簿</div>
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            className="w-8 h-8 rounded-[9px] hover:bg-[var(--hover-bg)] text-dim hover:text-main flex items-center justify-center transition shrink-0"
            title={collapsed ? '展开侧栏' : '收起侧栏'}
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        {/* Primary Nav */}
        <nav className={`mt-9 space-y-1.5 w-full ${collapsed ? 'flex flex-col items-center' : ''}`}>
          {primaryNav.map((item) => {
            const Icon = item.icon;
            const active = currentView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                title={collapsed ? item.label : undefined}
                className={`nav-item min-h-[44px] text-sm flex items-center transition ${
                  collapsed ? 'w-11 justify-center px-0' : 'w-full justify-between px-3.5'
                } ${active ? 'active' : ''}`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  {!collapsed && <span>{item.label}</span>}
                </span>
                {!collapsed && item.badge !== undefined && (
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--hover-bg)] text-dim tabular-nums">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Primary CTA */}
        <div className={`mt-6 space-y-2 w-full ${collapsed ? 'flex flex-col items-center' : ''}`}>
          <button
            type="button"
            onClick={() => openEntryModal('manual')}
            title="记一笔"
            className={`btn-accent pressable h-[46px] rounded-[13px] font-semibold text-sm flex items-center justify-center gap-2 ${
              collapsed ? 'w-11 px-0' : 'w-full px-4'
            }`}
          >
            <Plus className="w-4 h-4 shrink-0" />
            {!collapsed && <span>记一笔</span>}
          </button>

          <button
            type="button"
            onClick={() => openEntryModal('vision')}
            title="AI 识票入账"
            className={`btn-secondary pressable h-[38px] rounded-[11px] text-xs font-medium flex items-center justify-center gap-1.5 ${
              collapsed ? 'w-11 px-0' : 'w-full px-3'
            }`}
          >
            <ScanLine className="w-3.5 h-3.5 shrink-0 text-accent" />
            {!collapsed && <span>AI 识票入账</span>}
          </button>
        </div>

        {/* Bottom Utility Nav */}
        <div className={`mt-auto pt-4 border-t border-hairline space-y-1 w-full ${collapsed ? 'flex flex-col items-center' : ''}`}>
          <button
            type="button"
            onClick={() => handleNavClick('data-center')}
            title="档案室"
            className={`nav-item min-h-[40px] text-sm flex items-center ${
              collapsed ? 'w-11 justify-center px-0' : 'w-full justify-between px-3.5'
            } ${currentView === 'data-center' ? 'active' : ''}`}
          >
            <span className="flex items-center gap-3">
              <Archive className="w-[17px] h-[17px] shrink-0" />
              {!collapsed && <span>档案室</span>}
            </span>
            {!collapsed && healthAlerts.length > 0 && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-accent-soft text-accent font-semibold tabular-nums">
                {healthAlerts.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('settings')}
            title="整备"
            className={`nav-item min-h-[40px] text-sm flex items-center ${
              collapsed ? 'w-11 justify-center px-0' : 'w-full justify-between px-3.5'
            } ${currentView === 'settings' ? 'active' : ''}`}
          >
            <span className="flex items-center gap-3">
              <Settings className="w-[17px] h-[17px] shrink-0" />
              {!collapsed && <span>整备</span>}
            </span>
            {!collapsed && mcpPendingActions.length > 0 ? (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-accent text-[var(--on-accent)] font-semibold tabular-nums">
                {mcpPendingActions.length}
              </span>
            ) : !collapsed && hasUpdate ? (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-accent-soft text-accent font-semibold">
                新版本
              </span>
            ) : null}
          </button>
        </div>
      </aside>

      {/* ==================== MOBILE STICKY HEADER (< 680px) ==================== */}
      <header className="desk:hidden sticky top-0 z-30 pt-[var(--safe-top)] glass-header-mobile">
        <div className="h-[52px] px-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => handleNavClick('dashboard')}
            className="flex items-center gap-2.5 min-w-0 text-left"
          >
            <div
              className="w-[32px] h-[32px] rounded-[9px] text-[#f9ebd0] flex items-center justify-center shrink-0 shadow-sm ring-1 ring-white/10"
              style={{ background: 'linear-gradient(140deg, #1d1a29 0%, #302847 100%)' }}
            >
              <StarlightEmblem className="w-[18px] h-[18px]" />
            </div>
            <div className="min-w-0">
              <div className="font-serif-display font-semibold text-[16.5px] text-main leading-tight truncate">旅费账簿</div>
            </div>
          </button>

          {/* Compact Square Icon Buttons on Mobile Header */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleNavClick('data-center')}
              className={`relative w-9 h-9 rounded-[11px] btn-secondary flex items-center justify-center ${
                currentView === 'data-center' ? 'border-[var(--accent)] text-accent bg-accent-soft' : 'text-sub'
              }`}
              title="账簿档案室"
            >
              <Archive className="w-[17px] h-[17px]" />
              {healthAlerts.length > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-accent" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleNavClick('settings')}
              className={`relative w-9 h-9 rounded-[11px] btn-secondary flex items-center justify-center ${
                currentView === 'settings' ? 'border-[var(--accent)] text-accent bg-accent-soft' : 'text-sub'
              }`}
              title="账簿整备与 AI/MCP 配置"
            >
              <Settings className="w-[17px] h-[17px]" />
              {(mcpPendingActions.length > 0 || hasUpdate) && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-accent" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* ==================== MOBILE FLOATING FROSTED CAPSULE DOCK + AI SCAN + '+' ORB (< 680px) ==================== */}
      <div className="desk:hidden fixed bottom-0 left-0 right-0 z-30 pointer-events-none px-3 pb-[calc(10px+var(--safe-bottom))]">
        <div className="max-w-[460px] mx-auto flex items-center gap-2">
          {/* Frosted Capsule Dock (4 Tabs, Continuous Finger-Tracking Pill Scrub + Re-tap Scroll to Top) */}
          <nav
            ref={mobileDockRef}
            onPointerDown={handleDockPointerDown}
            onPointerMove={handleDockPointerMove}
            onPointerUp={handleDockPointerEnd}
            onPointerCancel={handleDockPointerEnd}
            className="pointer-events-auto relative flex-1 min-w-0 floating-dock rounded-full p-1.5 grid grid-cols-4 gap-0.5 touch-none select-none"
          >
            {/* Continuous Sliding Active Pill Indicator */}
            {pillProgress >= 0 && (
              <span
                ref={pillRef}
                aria-hidden="true"
                style={{
                  width: 'calc((100% - 12px) / 4)',
                  transform: `translate3d(${pillProgress * 100}%, 0, 0)`,
                  transition: isScrubbingDock
                    ? 'none'
                    : 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)',
                  willChange: 'transform',
                }}
                className="pointer-events-none absolute top-1.5 bottom-1.5 left-1.5 rounded-full bg-accent-soft shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]"
              />
            )}

            {primaryNav.map((item, idx) => {
              const Icon = item.icon;
              const active = highlightedDockIdx === idx;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (suppressDockClickRef.current) return;
                    handleNavClick(item.id);
                  }}
                  className={`relative z-10 pressable h-[46px] rounded-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                    active ? 'text-accent' : 'text-sub hover:text-main'
                  }`}
                >
                  <Icon className={`w-[18px] h-[18px] transition-transform duration-200 ${active ? 'scale-110' : ''}`} />
                  <span className={`text-[10px] leading-none mt-0.5 ${active ? 'font-semibold' : 'font-medium'}`}>
                    {item.label}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Quick AI Vision Scan Floating Button */}
          <button
            type="button"
            onClick={() => openEntryModal('vision')}
            aria-label="AI 识图记账"
            title="AI 识图记账"
            className="pointer-events-auto pressable w-[48px] h-[48px] rounded-full floating-dock text-accent flex items-center justify-center shrink-0 border border-[var(--accent)]/30"
          >
            <ScanLine className="w-[19px] h-[19px]" />
          </button>

          {/* Standalone Floating Circular '+' CTA */}
          <button
            type="button"
            onClick={() => openEntryModal('manual')}
            aria-label="记一笔"
            title="记一笔"
            className="pointer-events-auto pressable w-[54px] h-[54px] rounded-full btn-accent flex items-center justify-center shrink-0 ring-1 ring-white/30"
          >
            <Plus className="w-6 h-6" />
          </button>
        </div>
      </div>
    </>
  );
}
