import { useEffect, useState, type ChangeEvent } from 'react';
import { Check, ImagePlus } from 'lucide-react';
import type { ThemeId } from '../../../../shared/types';
import { useApp } from '../../context/AppContext';
import { compressWallpaperImage } from '../../utils/wallpaper';

const THEMES: Array<{ id: ThemeId; name: string; sub: string; swatches: [string, string, string] }> = [
  { id: 'mist', name: '温暖纸张', sub: '暖纸赤陶默认', swatches: ['#f3efe7', '#fefcf7', '#b85c3b'] },
  { id: 'obsidian', name: '墨夜', sub: '深邃低眩光', swatches: ['#1b1c1a', '#242521', '#d47a5b'] },
  { id: 'latte', name: '晴空青绿', sub: '清爽现代浅色', swatches: ['#f4f7fb', '#ffffff', '#0f9b6e'] },
  { id: 'aurora', name: '极光深空', sub: '深空渐变毛玻璃', swatches: ['#0d111f', '#141b30', '#38bdf8'] },
  { id: 'sakura', name: '樱花物语', sub: '柔和粉雾', swatches: ['#faf2f5', '#fffdfe', '#c9527e'] },
];

const PRESET_OPTIONS = [
  { key: 'mesh1', title: '霓虹流体', bg: 'linear-gradient(125deg, #0ea5e9, #6366f1, #ec4899)' },
  { key: 'mesh2', title: '深海森林', bg: 'linear-gradient(135deg, #064e3b, #0f766e, #0284c7)' },
  { key: 'mesh3', title: '落日云霞', bg: 'linear-gradient(135deg, #fde68a, #fca5a5, #c4b5fd)' },
] as const;

export function AppearanceSection() {
  const {
    settings,
    activeWallpaper,
    applyThemeLocal,
    applyGlassLocal,
    applyPresetWallpaper,
    applyImageWallpaper,
    clearWallpaper,
    showToast,
  } = useApp();

  const [blur, setBlur] = useState(14);
  const [opacity, setOpacity] = useState(96);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setBlur(settings.glassBlur);
    setOpacity(settings.cardOpacity);
  }, [settings]);

  async function handleWallpaperUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || uploading) return;
    setUploading(true);
    try {
      const dataUrl = await compressWallpaperImage(file);
      await applyImageWallpaper(dataUrl);
    } catch {
      showToast('读取图片失败，请换一张图片重试', 'error');
    } finally {
      setUploading(false);
    }
  }

  const customImageUrl = activeWallpaper?.kind === 'image' ? activeWallpaper.data : null;

  return (
    <div className="glass-card rounded-[20px] p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-serif-display text-[20px] sm:text-[22px] font-semibold text-main leading-snug">
            外观与主题
          </h2>
          <p className="text-xs text-sub mt-1">主题实时切换，个人壁纸图片仅保存在当前设备本地。</p>
        </div>
        <button
          type="button"
          onClick={() => void clearWallpaper()}
          className="btn-secondary text-xs px-3.5 h-9 rounded-[10px] font-medium cursor-pointer"
        >
          恢复默认背景
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs">
        {THEMES.map((t, idx) => {
          const active = settings?.theme === t.id;
          const isLastOdd = idx === THEMES.length - 1;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => applyThemeLocal(t.id, true)}
              className={`p-3.5 rounded-[14px] border flex gap-2.5 transition text-left cursor-pointer ${
                isLastOdd
                  ? 'col-span-2 sm:col-span-1 flex-row items-center justify-between sm:flex-col sm:items-start'
                  : 'flex-col items-start'
              } ${
                active
                  ? 'border-[var(--accent)] bg-accent-soft'
                  : 'border-hairline bg-subtle hover:border-[var(--accent)]'
              }`}
            >
              <div className="flex items-center gap-1.5 shrink-0">
                {t.swatches.map((hex, i) => (
                  <span key={i} className="w-5 h-5 rounded-full border border-black/10" style={{ background: hex }} />
                ))}
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-main truncate">{t.name}</div>
                <div className="text-[11px] text-dim mt-0.5 truncate">{t.sub}</div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-4 border-t border-hairline">
        <div className="lg:col-span-6 space-y-2.5">
          <div className="text-xs font-semibold text-sub">页面背景壁纸（预设 / 上传本机图片）</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {PRESET_OPTIONS.map((p) => {
              const selected = activeWallpaper?.kind === 'preset' && activeWallpaper.data === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => void applyPresetWallpaper(p.key)}
                  className={`relative h-16 rounded-[12px] border hover:scale-[1.01] transition cursor-pointer overflow-hidden ${
                    selected
                      ? 'border-[var(--accent)] ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-base)]'
                      : 'border-hairline'
                  }`}
                  style={{ background: p.bg }}
                  title={p.title}
                >
                  {selected && (
                    <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-white/95 text-[#282622] flex items-center justify-center shadow-sm">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </button>
              );
            })}
            <label
              className={`relative h-16 rounded-[12px] overflow-hidden flex flex-col items-center justify-center cursor-pointer text-[11px] transition ${
                customImageUrl
                  ? 'border border-[var(--accent)] ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-base)] text-white'
                  : 'border border-dashed border-[var(--card-border)] hover:border-[var(--accent)] text-sub'
              }`}
              style={
                customImageUrl
                  ? {
                      backgroundImage: `url("${customImageUrl.replace(/"/g, '%22')}")`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                    }
                  : undefined
              }
            >
              {customImageUrl && <span className="absolute inset-0 bg-black/40" aria-hidden="true" />}
              {customImageUrl && (
                <span className="absolute top-1 right-1 px-1.5 py-[1px] rounded-full bg-white/92 text-[#282622] text-[9px] font-semibold leading-tight z-10">
                  已应用
                </span>
              )}
              <ImagePlus className="relative z-10 w-4 h-4 mb-0.5" />
              <span className="relative z-10 font-medium">
                {uploading ? '处理中…' : customImageUrl ? '更换本地图' : '上传本地图'}
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleWallpaperUpload(e)}
              />
            </label>
          </div>
        </div>

        <div className="lg:col-span-6 space-y-3.5 text-xs flex flex-col justify-center">
          <div>
            <div className="flex justify-between text-sub mb-1.5">
              <span>毛玻璃模糊度</span>
              <span className="font-semibold text-main tabular-nums">{blur}px</span>
            </div>
            <input
              type="range"
              min={0}
              max={32}
              value={blur}
              onChange={(e) => {
                const v = Number(e.target.value);
                setBlur(v);
                applyGlassLocal(v, opacity, false);
              }}
              onMouseUp={() => applyGlassLocal(blur, opacity, true)}
              onTouchEnd={() => applyGlassLocal(blur, opacity, true)}
              className="w-full accent-[var(--accent)]"
            />
          </div>
          <div>
            <div className="flex justify-between text-sub mb-1.5">
              <span>卡片不透明度</span>
              <span className="font-semibold text-main tabular-nums">{opacity}%</span>
            </div>
            <input
              type="range"
              min={50}
              max={100}
              value={opacity}
              onChange={(e) => {
                const v = Number(e.target.value);
                setOpacity(v);
                applyGlassLocal(blur, v, false);
              }}
              onMouseUp={() => applyGlassLocal(blur, opacity, true)}
              onTouchEnd={() => applyGlassLocal(blur, opacity, true)}
              className="w-full accent-[var(--accent)]"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
