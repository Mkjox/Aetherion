import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { mmkvStorage } from './storage';

export type ThemeMode = 'light' | 'dark' | 'oled';
export type FontFamily = 'system' | 'serif' | 'monospace';

interface PreferencesState {
    mode: ThemeMode;
    fontSize: number;
    fontFamily: FontFamily;
    setMode: (mode: ThemeMode) => void;
    setFontSize: (size: number) => void;
    setFontFamily: (font: FontFamily) => void;
}

export const useThemeStore = create<PreferencesState>()(
    persist(
        set => ({
            mode: 'light',
            fontSize: 16,
            fontFamily: 'system',
            setMode: mode => set({ mode }),
            setFontSize: fontSize => set({ fontSize }),
            setFontFamily: fontFamily => set({ fontFamily }),
        }),
        {
            name: 'preferences-storage',
            storage: createJSONStorage(() => mmkvStorage),
        }
    )
);
