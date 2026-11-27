import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { storage } from './storage';

export type ThemeMode = 'light' | 'dark' | 'oled';
export type FontFamily = 'system' | 'serif' | 'monospace';
export type OverlayMode = 'none' | 'sepia' | 'dim';
export type FilterOpacity = 0 | 0.2 | 0.35 | 0.5;
export type PdfScaleMode = 'auto' | 'width' | 'page';

interface PreferencesState {
    mode: ThemeMode;
    fontSize: number;
    fontFamily: FontFamily;
    pdfNightMode: boolean;
    overlayMode: OverlayMode; // Added overlay mode
    filterOpacity: FilterOpacity;
    pdfScaleMode: PdfScaleMode;
    setMode: (mode: ThemeMode) => void;
    setFontSize: (size: number) => void;
    setFontFamily: (font: FontFamily) => void;
    setPdfNightMode: (enabled: boolean) => void;
    setOverlayMode: (mode: OverlayMode) => void; // Added setter
    setFilterOpacity: (opacity: FilterOpacity) => void;
    setPdfScaleMode: (mode: PdfScaleMode) => void;
}

export const useThemeStore = create<PreferencesState>()(
    persist(
        set => ({
            mode: 'light',
            fontSize: 16,
            fontFamily: 'system',
            pdfNightMode: false,
            overlayMode: 'none',
            filterOpacity: 0,
            pdfScaleMode: 'auto',
            setMode: mode => set({ mode }),
            setFontSize: fontSize => set({ fontSize }),
            setFontFamily: fontFamily => set({ fontFamily }),
            setPdfNightMode: enabled => set({ pdfNightMode: enabled }),
            setOverlayMode: mode => set({ overlayMode: mode }),
            setFilterOpacity: filterOpacity => set({ filterOpacity }),
            setPdfScaleMode: pdfScaleMode => set({ pdfScaleMode }),
        }),


        {
            name: 'preferences-storage',
            storage: createJSONStorage(() => storage),
        }
    )
);
