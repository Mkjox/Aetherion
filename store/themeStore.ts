import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { storage } from './storage';

export type ThemeMode = 'light' | 'dark' | 'oled';
export type FontFamily = 'system' | 'serif' | 'monospace';
export type OverlayMode = 'none' | 'sepia' | 'dim';
export type FilterOpacity = 0 | 0.2 | 0.35 | 0.5;
export type PdfScaleMode = 'auto' | 'width' | 'page';
export type TextAlignMode = 'left' | 'justify';
export type LibrarySortMode = 'recent' | 'added' | 'title' | 'extension';

interface PreferencesState {
    mode: ThemeMode;
    fontSize: number;
    fontFamily: FontFamily;
    lineHeight: number;
    pageMargin: number;
    textAlign: TextAlignMode;
    keepAwake: boolean;
    librarySort: LibrarySortMode;
    imagePageNavigation: boolean;
    showPageThumbnail: boolean;
    categories: string[];
    pdfNightMode: boolean;
    overlayMode: OverlayMode; // Added overlay mode
    filterOpacity: FilterOpacity;
    pdfScaleMode: PdfScaleMode;
    setMode: (mode: ThemeMode) => void;
    setFontSize: (size: number) => void;
    setFontFamily: (font: FontFamily) => void;
    setLineHeight: (lineHeight: number) => void;
    setPageMargin: (margin: number) => void;
    setTextAlign: (align: TextAlignMode) => void;
    setKeepAwake: (enabled: boolean) => void;
    setLibrarySort: (sort: LibrarySortMode) => void;
    setImagePageNavigation: (enabled: boolean) => void;
    setShowPageThumbnail: (enabled: boolean) => void;
    addCategory: (category: string) => void;
    removeCategory: (category: string) => void;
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
            lineHeight: 1.5,
            pageMargin: 20,
            textAlign: 'left',
            keepAwake: true,
            librarySort: 'recent',
            imagePageNavigation: false,
            showPageThumbnail: false,
            categories: ['Reading', 'Finished'],
            pdfNightMode: false,
            overlayMode: 'none',
            filterOpacity: 0,
            pdfScaleMode: 'auto',
            setMode: mode => set({ mode }),
            setFontSize: fontSize => set({ fontSize }),
            setFontFamily: fontFamily => set({ fontFamily }),
            setLineHeight: lineHeight => set({ lineHeight }),
            setPageMargin: pageMargin => set({ pageMargin }),
            setTextAlign: textAlign => set({ textAlign }),
            setKeepAwake: keepAwake => set({ keepAwake }),
            setLibrarySort: librarySort => set({ librarySort }),
            setImagePageNavigation: imagePageNavigation => set({ imagePageNavigation }),
            setShowPageThumbnail: showPageThumbnail => set({ showPageThumbnail }),
            addCategory: category => set((state) => ({
                categories: state.categories.includes(category)
                    ? state.categories
                    : [...state.categories, category],
            })),
            removeCategory: category => set((state) => ({
                categories: state.categories.filter((item) => item !== category),
            })),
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
