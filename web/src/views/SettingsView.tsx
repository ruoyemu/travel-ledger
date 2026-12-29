import { useRef, useState, type RefObject } from 'react';
import { SegmentedSlider } from '../components/SegmentedSlider';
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

        <SegmentedSlider<SettingsSectionTab>
          variant="card"
          ariaLabel="整备分组"
          value={activeTab}
          onChange={setActiveTab}
          options={[
            { value: 'all', label: '全部' },
            { value: 'system', label: '运行与备份' },
            { value: 'appearance', label: '外观' },
            { value: 'integrations', label: '接入与提醒' },
          ]}
          className="w-full sm:w-auto grid grid-cols-4 sm:inline-flex text-xs"
          buttonClassName="px-2 sm:px-3 py-1.5 whitespace-nowrap"
        />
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
