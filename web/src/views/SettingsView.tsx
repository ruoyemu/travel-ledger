import { useRef, useState, type RefObject } from 'react';
import { AppearanceSection } from './settings/AppearanceSection';
import { IntegrationsSection } from './settings/IntegrationsSection';
import { RuntimeBackupSection } from './settings/RuntimeBackupSection';

type SettingsSectionTab = 'all' | 'system' | 'appearance' | 'integrations';

export function SettingsView() {
  const [activeTab, setActiveTab] = useState<SettingsSectionTab>('all');
  const mcpSectionRef = useRef<HTMLDivElement | null>(null);
  const webhookSectionRef = useRef<HTMLDivElement | null>(null);

  function jumpToPanel(ref: RefObject<HTMLDivElement | null>) {
    if (activeTab !== 'all' && activeTab !== 'integrations') {
      setActiveTab('integrations');
    }
    window.setTimeout(() => {
      ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }

  return (
    <section className="space-y-6 view-enter">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif-display text-[30px] sm:text-[38px] font-semibold text-main leading-tight">
          账簿整备
        </h1>

        <div className="segmented-track inline-flex text-xs">
          {(
            [
              { id: 'all', label: '全部' },
              { id: 'system', label: '运行与备份' },
              { id: 'appearance', label: '外观' },
              { id: 'integrations', label: '接入与提醒' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`segmented-pill px-3 py-1.5 cursor-pointer ${activeTab === t.id ? 'active' : ''}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {(activeTab === 'all' || activeTab === 'system') && (
        <RuntimeBackupSection
          onJumpToMcp={() => jumpToPanel(mcpSectionRef)}
          onJumpToWebhook={() => jumpToPanel(webhookSectionRef)}
        />
      )}

      {(activeTab === 'all' || activeTab === 'appearance') && <AppearanceSection />}

      {(activeTab === 'all' || activeTab === 'integrations') && (
        <IntegrationsSection mcpSectionRef={mcpSectionRef} webhookSectionRef={webhookSectionRef} />
      )}
    </section>
  );
}
