import { useEffect, useState } from 'react';
import { BackupExportCard } from './BackupExportCard';
import { loadOpsMeta, OPS_META_KEY, type OpsMeta } from './opsMeta';
import { DevicesAccessCard, RuntimeStatusCards } from './RuntimeStatusCard';

export function RuntimeBackupSection({
  onJumpToMcp,
  onJumpToWebhook,
}: {
  onJumpToMcp: () => void;
  onJumpToWebhook: () => void;
}) {
  const [ops, setOps] = useState<OpsMeta>(() => loadOpsMeta());

  useEffect(() => {
    try {
      localStorage.setItem(OPS_META_KEY, JSON.stringify(ops));
    } catch {
      // ignore quota error
    }
  }, [ops]);

  return (
    <div className="space-y-6">
      <RuntimeStatusCards ops={ops} onJumpToWebhook={onJumpToWebhook} />
      <BackupExportCard ops={ops} setOps={setOps} />
      <DevicesAccessCard onJumpToMcp={onJumpToMcp} />
    </div>
  );
}
