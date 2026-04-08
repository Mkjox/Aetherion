import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { storage } from './storage';

export type ThemeMode = 'light' | 'dark' | 'oled';
export type FontFamily = 'system' | 'serif' | 'monospace';
export type OverlayMode = 'none' | 'sepia' | 'dim';

interface PreferencesState {
    mode: ThemeMode;
    fontSize: number;
    fontFamily: FontFamily;
    pdfNightMode: boolean;
    overlayMode: OverlayMode; // Added overlay mode
    setMode: (mode: ThemeMode) => void;
    setFontSize: (size: number) => void;
    setFontFamily: (font: FontFamily) => void;
    setPdfNightMode: (enabled: boolean) => void;
    setOverlayMode: (mode: OverlayMode) => void; // Added setter
}

export const useThemeStore = create<PreferencesState>()(
    persist(
        set => ({
            mode: 'light',
            fontSize: 16,
            fontFamily: 'system',
            pdfNightMode: false,
            overlayMode: 'none',
            setMode: mode => set({ mode }),
            setFontSize: fontSize => set({ fontSize }),
            setFontFamily: fontFamily => set({ fontFamily }),
            setPdfNightMode: enabled => set({ pdfNightMode: enabled }),
            setOverlayMode: mode => set({ overlayMode: mode }),
        }),


        {
            name: 'preferences-storage',
            storage: createJSONStorage(() => storage),
        }
    )
);
