import { useCallback, useEffect, useState } from 'react';
import { getSettings, saveSettings, STORAGE_KEYS } from './storage';
import type { MorarySettings, ThemeMode } from './types';

function resolveEffectiveTheme(mode: ThemeMode): 'light' | 'dark' {
  if (mode === 'light' || mode === 'dark') return mode;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyTheme(mode: ThemeMode): 'light' | 'dark' {
  const effective = resolveEffectiveTheme(mode);
  document.documentElement.dataset.theme = effective;
  return effective;
}

/**
 * Hook compartilhado de tema entre Popup, Side Panel e página de microfone.
 * Escuta tanto `chrome.storage.onChanged` (sincroniza todas as telas abertas)
 * quanto mudanças no tema do sistema operacional quando está em "Automático".
 */
export function useTheme() {
  const [themeMode, setThemeMode] = useState<ThemeMode>('system');
  const [effectiveTheme, setEffectiveTheme] = useState<'light' | 'dark'>(() =>
    resolveEffectiveTheme('system'),
  );

  useEffect(() => {
    void getSettings().then((settings) => {
      setThemeMode(settings.theme);
      setEffectiveTheme(applyTheme(settings.theme));
    });

    const handleStorageChange = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string,
    ) => {
      if (areaName !== 'local') return;
      const settingsChange = changes[STORAGE_KEYS.settings];
      if (settingsChange?.newValue) {
        const nextMode = (settingsChange.newValue as MorarySettings).theme ?? 'system';
        setThemeMode(nextMode);
        setEffectiveTheme(applyTheme(nextMode));
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);
    return () => chrome.storage.onChanged.removeListener(handleStorageChange);
  }, []);

  useEffect(() => {
    if (themeMode !== 'system') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleMediaChange = () => {
      setEffectiveTheme(applyTheme('system'));
    };
    media.addEventListener('change', handleMediaChange);
    return () => media.removeEventListener('change', handleMediaChange);
  }, [themeMode]);

  const setTheme = useCallback(async (mode: ThemeMode) => {
    setThemeMode(mode);
    setEffectiveTheme(applyTheme(mode));
    const current = await getSettings();
    await saveSettings({ ...current, theme: mode });
  }, []);

  const toggleTheme = useCallback(async () => {
    const next: ThemeMode = effectiveTheme === 'dark' ? 'light' : 'dark';
    await setTheme(next);
  }, [effectiveTheme, setTheme]);

  return { themeMode, effectiveTheme, setTheme, toggleTheme };
}
