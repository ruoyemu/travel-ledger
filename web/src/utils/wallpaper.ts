import { PRESET_WALLPAPERS } from './format';

export type LocalWallpaper = { kind: 'preset' | 'image'; data: string };

export function applyWallpaperToDom(wp: LocalWallpaper | null): void {
  const wall = document.getElementById('app-wallpaper');
  const overlay = document.getElementById('app-wallpaper-overlay');
  if (!wall || !overlay) return;

  document.documentElement.classList.toggle('has-custom-wallpaper', Boolean(wp));

  if (!wp) {
    wall.style.backgroundImage = '';
    wall.style.backgroundSize = '';
    wall.style.backgroundPosition = '';
    wall.style.backgroundRepeat = '';
    overlay.style.background = 'transparent';
    return;
  }

  if (wp.kind === 'preset') {
    wall.style.backgroundImage = PRESET_WALLPAPERS[wp.data] || '';
    wall.style.backgroundSize = 'cover';
    wall.style.backgroundPosition = 'center';
    wall.style.backgroundRepeat = 'no-repeat';
    overlay.style.background = 'rgba(15, 23, 42, 0.08)';
    return;
  }

  const safeData = wp.data.replace(/"/g, '%22');
  wall.style.backgroundImage = `url("${safeData}")`;
  wall.style.backgroundSize = 'cover';
  wall.style.backgroundPosition = 'center';
  wall.style.backgroundRepeat = 'no-repeat';
  overlay.style.background = 'rgba(15, 23, 42, 0.22)';
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('读取图片失败'));
    reader.readAsDataURL(file);
  });
}

/**
 * Compress large phone camera photos before storing in IndexedDB and applying to CSS background.
 * Keeps long edge <= 1600px JPEG (0.84) so Android WebView renders smoothly without OOM.
 */
export async function compressWallpaperImage(
  file: File,
  maxEdge = 1600,
  quality = 0.84
): Promise<string> {
  const rawUrl = await readFileAsDataUrl(file);
  if (!rawUrl || file.type === 'image/svg+xml') {
    return rawUrl;
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('无法解析该图片文件，请更换 JPG / PNG / WebP 图片'));
    el.src = rawUrl;
  });

  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) {
    throw new Error('图片尺寸无效，请更换其他图片');
  }

  const scale = Math.min(1, maxEdge / Math.max(w, h));
  if (scale >= 1 && rawUrl.length < 900_000) {
    return rawUrl;
  }

  try {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return rawUrl;

    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const compressed = canvas.toDataURL('image/jpeg', quality);
    return compressed && compressed.length < rawUrl.length ? compressed : rawUrl;
  } catch {
    return rawUrl;
  }
}
