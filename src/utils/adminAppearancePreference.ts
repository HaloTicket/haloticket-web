import { useSyncExternalStore, type CSSProperties } from 'react';

export type AdminDensity = 'spacious' | 'standard' | 'compact';
export const defaultAdminAppearance = { accent: '#2563eb', density: 'standard' as AdminDensity };
const storageKey = 'haloticket_admin_appearance';
const changed = 'admin-appearance-changed';

function subscribe(callback: () => void) {
  window.addEventListener(changed, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(changed, callback);
    window.removeEventListener('storage', callback);
  };
}

function snapshot() {
  try { return localStorage.getItem(storageKey); }
  catch { return null; }
}

export function useAdminAppearance() {
  const saved = useSyncExternalStore(subscribe, snapshot, () => null);
  if (!saved) return defaultAdminAppearance;
  try {
    const value = JSON.parse(saved);
    const accent = /^#[a-f0-9]{6}$/i.test(value?.accent) ? String(value.accent) : defaultAdminAppearance.accent;
    const density: AdminDensity = value?.density === 'compact' || value?.density === 'spacious' ? value.density : 'standard';
    return { accent, density };
  } catch { return defaultAdminAppearance; }
}

export function saveAdminAppearance(value: { accent: string; density: AdminDensity }) {
  localStorage.setItem(storageKey, JSON.stringify(value));
  window.dispatchEvent(new Event(changed));
}

function readableButton(accent: string) {
  const channels = [1, 3, 5].map(offset => parseInt(accent.slice(offset, offset + 2), 16));
  const luminance = (color: number[]) => color.map(channel => {
    const linear = channel / 255;
    return linear <= 0.04045 ? linear / 12.92 : ((linear + 0.055) / 1.055) ** 2.4;
  }).reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
  let result = channels;
  for (let step = 1; (1.05 / (luminance(result) + 0.05)) < 4.5; step++) {
    result = channels.map(channel => Math.round(channel * (1 - step * 0.05)));
  }
  return '#' + result.map(channel => channel.toString(16).padStart(2, '0')).join('');
}

export function adminAccentStyle(accent: string, dark: boolean, preview = false): CSSProperties | undefined {
  if (!preview && accent === defaultAdminAppearance.accent) return;
  const button = readableButton(accent);
  return {
    '--color-brand-primary': accent,
    '--color-brand-button': button,
    '--color-brand-text': dark ? `color-mix(in srgb, ${accent} 56%, white)` : button,
    '--color-brand-on-button': '#fff',
  } as CSSProperties;
}
