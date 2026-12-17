import { useEffect, useState, type ChangeEvent } from 'react';
import { ImagePlus } from 'lucide-react';
import type { ThemeId } from '../../../../shared/types';
import { useApp } from '../../context/AppContext';

const THEMES: Array<{ id: ThemeId; name: string; sub: string; swatches: [string, string, string] }> = [
  { id: 'mist', name: '温暖纸张', sub: '暖纸赤陶默认', swatches: ['#f3efe7', '#fefcf7', '#b85c3b'] },
  { id: 'obsidian', name: '墨夜', sub: '深邃低眩光', swatches: ['#1b1c1a', '#242521', '#d47a5b'] },
  { id: 'latte', name: '晴空青绿', sub: '清爽现代浅色', swatches: ['#f4f7fb', '#ffffff', '#0f9b6e'] },
  { id: 'aurora', name: '极光深空', sub: '深空渐变毛玻璃', swatches: ['#0d111f', '#141b30', '#38bdf8'] },
  { id: 'sakura', name: '樱花物语', sub: '柔和粉雾', swatches: ['#faf2f5', '#fffdfe', '#c9527e'] },
];

export function AppearanceSection() {
  const { settings, applyThemeLocal, applyGlassLocal, applyPresetWallpaper, applyImageWallpaper, clearWallpaper } =
    useApp();

  const [blur, setBlur] = useState(14);
  const [opacity, setOpacity] = useState(96);

  useEffect(() => {
    if (!settings) return;
    setBlur(settings.glassBlur);
    setOpacity(settings.cardOpacity);
  }, [settings]);

  function handleWallpaperUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      void applyImageWallpaper(String(reader.result || ''));
    };
    reader.readAsDataURL(file);
  }

  return (
    <div className="glass-card rounded-[20px] p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-serif-display text-[20px] sm:text-[22px] font-semibold text-main leading-snug">
            外观与主题
          </h2>
          <p className="text-xs text-sub mt-1">主题实时切换，个人壁纸图片仅保存在当前浏览器本地。</p>
        </div>
        <button
          type="button"
          onClick={() => void clearWallpaper()}
          className="btn-secondary text-xs px-3.5 h-9 rounded-[10px] font-medium cursor-pointer"
        >
          恢复默认背景
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs">
        {THEMES.map((t) => {
          const active = settings?.theme === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => applyThemeLocal(t.id, true)}
              className={`p-3.5 rounded-[14px] border flex items-center justify-between sm:flex-col sm:items-start gap-2.5 transition text-left cursor-pointer ${
                active
                  ? 'border-[var(--accent)] bg-accent-soft'
                  : 'border-hairline bg-subtle hover:border-[var(--accent)]'
              }`}
            >
              <div className="flex items-center gap-1.5">
                {t.swatches.map((hex, i) => (
                  <span key={i} className="w-5 h-5 rounded-full border border-black/10" style={{ background: hex }} />
                ))}
              </div>
              <div>
                <div className="font-semibold text-main">{t.name}</div>
                <div className="text-[11px] text-dim mt-0.5">{t.sub}</div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-4 border-t border-hairline">
        <div className="lg:col-span-6 space-y-2.5">
          <div className="text-xs font-semibold text-sub">页面背景壁纸（预设 / 上传本机图片）</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() => void applyPresetWallpaper('mesh1')}
              className="h-16 rounded-[12px] border border-hairline hover:scale-[1.01] transition cursor-pointer"
              style={{ background: 'linear-gradient(125deg, #0ea5e9, #6366f1, #ec4899)' }}
              title="霓虹流体"
            />
            <button
              type="button"
              onClick={() => void applyPresetWallpaper('mesh2')}
              className="h-16 rounded-[12px] border border-hairline hover:scale-[1.01] transition cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #064e3b, #0f766e, #0284c7)' }}
              title="深海森林"
            />
            <button
              type="button"
              onClick={() => void applyPresetWallpaper('mesh3')}
              className="h-16 rounded-[12px] border border-hairline hover:scale-[1.01] transition cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #fde68a, #fca5a5, #c4b5fd)' }}
              title="落日云霞"
            />
            <label className="h-16 rounded-[12px] border border-dashed border-[var(--card-border)] hover:border-[var(--accent)] flex flex-col items-center justify-center cursor-pointer text-[11px] text-sub transition">
              <ImagePlus className="w-4 h-4 mb-0.5" />
              <span>上传本地图</span>
              <input type="file" accept="image/*" className="hidden" onChange={handleWallpaperUpload} />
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
