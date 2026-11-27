import { EPUBViewer, type EPUBViewerHandle } from '@/components/EPUBViewer';
import NativeEPUBViewer, { isNativeFolioAvailable } from '@/components/NativeEPUBViewer';
import NativeReadiumViewer, { isReadiumAvailable } from '@/components/NativeReadiumViewer';
import { PDFViewer } from '@/components/PDFViewer';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, StatusBar, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useBookStore } from '../../store/bookStore';
import { useThemeStore } from '../../store/themeStore';

export default function ReaderScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const { mode, fontSize, fontFamily, overlayMode, pdfNightMode, filterOpacity, pdfScaleMode, setMode, setFilterOpacity, setPdfScaleMode } = useThemeStore();
    const getBook = useBookStore(state => state.getBook);
    const updateBookProgress = useBookStore(state => state.updateBookProgress);

    const [showHeader, setShowHeader] = useState(true);
    const [showFilter, setShowFilter] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [totalPages, setTotalPages] = useState<number | null>(null);
    const [currentPage, setCurrentPage] = useState<number>(1);
    const epubViewerRef = useRef<EPUBViewerHandle>(null);
    const navigationLockRef = useRef<boolean>(false);
    const lockTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const PAGE_TURN_COOLDOWN_MS = 400;
    const queuedActionRef = useRef<'next' | 'prev' | null>(null);
    const touchStartX = useRef<number | null>(null);
    const touchStartY = useRef<number | null>(null);
    const totalPagesRef = useRef<number | null>(null);
    const pageIndicatorVisibleRef = useRef<boolean>(false);
    const pageIndicatorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [pageIndicatorVisible, setPageIndicatorVisible] = useState(false);
    const hasMeaningfulPageCount = (totalPages ?? 0) > 1;
    
    const book = getBook(id);
    const isLight = mode === 'light';
    const isOLED = mode === 'oled';

    // Debounce progress updates
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const onProgressChange = useCallback((page: number, numPages: number, cfi?: string) => {
        if (!book?.id) return;
        const previousTotal = totalPagesRef.current ?? null;
        // do not reduce a previously-known meaningful total back to 1
        const stableTotal = numPages > 1 ? numPages : (previousTotal && previousTotal > 1 ? previousTotal : 1);

        // only update if changed
        if (stableTotal !== previousTotal) {
            totalPagesRef.current = stableTotal;
            setTotalPages(stableTotal);
        }
        setCurrentPage(Math.max(1, Math.min(stableTotal, page)));

        if (timerRef.current) {
            clearTimeout(timerRef.current);
        }

        timerRef.current = setTimeout(() => {
            updateBookProgress(book.id, Math.max(1, Math.min(stableTotal, page)), stableTotal, cfi);
        }, 1000);
        // show page indicator briefly
        pageIndicatorVisibleRef.current = true;
        setPageIndicatorVisible(true);
        if (pageIndicatorTimerRef.current) clearTimeout(pageIndicatorTimerRef.current);
        pageIndicatorTimerRef.current = setTimeout(() => {
            pageIndicatorVisibleRef.current = false;
            setPageIndicatorVisible(false);
        }, 2000);
    }, [book?.id, updateBookProgress]);

    // cleanup timers on unmount
    useEffect(() => {
        return () => {
            if (timerRef.current) clearTimeout(timerRef.current);
            if (pageIndicatorTimerRef.current) clearTimeout(pageIndicatorTimerRef.current);
            navigationLockRef.current = false;
            if (lockTimeoutRef.current) clearTimeout(lockTimeoutRef.current);
        };
    }, []);

    const pdfSource = useMemo(() => ({
        uri: book?.uri,
        cache: true
    }), [book?.uri]);

    const pdfStyle = useMemo(() => ({
        flex: 1,
        backgroundColor: isLight ? '#f3f4f6' : (isOLED ? '#000000' : '#171717'),
    }), [isLight, isOLED]);

    // Compute the effective theme for EPUB viewers
    // Sepia is checked first since it's an overlay mode that should work with light theme
    const computedTheme = overlayMode === 'sepia' ? 'sepia' : (mode === 'dark' ? 'dark' : (mode === 'oled' ? 'oled' : 'light'));

    const cycleTheme = useCallback(() => {
        try {
            const themes: ('light' | 'dark' | 'oled')[] = ['light', 'dark', 'oled'];
            const currentIndex = themes.indexOf(mode);
            if (currentIndex === -1) {
                setMode('light');
                return;
            }
            const nextMode = themes[(currentIndex + 1) % themes.length];
            setMode(nextMode);
        } catch (e) {
            console.error('cycleTheme error:', e);
        }
    }, [mode, setMode]);

    const cyclePdfScaleMode = useCallback(() => {
        const order: ('auto' | 'width' | 'page')[] = ['auto', 'width', 'page'];
        const nextIndex = (order.indexOf(pdfScaleMode) + 1) % order.length;
        setPdfScaleMode(order[nextIndex]);
    }, [pdfScaleMode, setPdfScaleMode]);

    // Reference a few variables to avoid "assigned but never used" compile errors
    useEffect(() => {
        void pdfNightMode;
        void setShowHeader;
        void isLoading;
        void setIsLoading;
        void currentPage;
        void setCurrentPage;
        void pageIndicatorVisible;
        void hasMeaningfulPageCount;
        void pdfSource;
        void pdfStyle;
    }, [pdfNightMode, setShowHeader, isLoading, setIsLoading, currentPage, setCurrentPage, pageIndicatorVisible, hasMeaningfulPageCount, pdfSource, pdfStyle]);

    const handleTouchStart = useCallback((event: any) => {
        touchStartX.current = event.nativeEvent.locationX;
        touchStartY.current = event.nativeEvent.locationY;
    }, []);

    const handleTouchEnd = useCallback((event: any) => {
        if (touchStartX.current === null || touchStartY.current === null) return;

        const deltaX = event.nativeEvent.locationX - touchStartX.current;
        const deltaY = event.nativeEvent.locationY - touchStartY.current;
        const isHorizontalSwipe = Math.abs(deltaX) > 60 && Math.abs(deltaX) > Math.abs(deltaY);

        if (isHorizontalSwipe) {
            // prevent flooding page turns; honor navigation lock
            const action: 'next' | 'prev' = deltaX < 0 ? 'next' : 'prev';
            if (!navigationLockRef.current) {
                navigationLockRef.current = true;
                queuedActionRef.current = null; // clear any previously queued action
                if (action === 'next') {
                    epubViewerRef.current?.nextPage();
                } else {
                    epubViewerRef.current?.prevPage();
                }
                // start cooldown timer to prevent rapid swipes
                if (lockTimeoutRef.current) clearTimeout(lockTimeoutRef.current);
                lockTimeoutRef.current = setTimeout(() => {
                    navigationLockRef.current = false;
                    lockTimeoutRef.current = null;
                    // if user queued another action while locked, attempt it now
                    if (queuedActionRef.current) {
                        const queued = queuedActionRef.current;
                        queuedActionRef.current = null;
                        navigationLockRef.current = true;
                        if (queued === 'next') epubViewerRef.current?.nextPage(); else epubViewerRef.current?.prevPage();
                        if (lockTimeoutRef.current) clearTimeout(lockTimeoutRef.current);
                        lockTimeoutRef.current = setTimeout(() => { navigationLockRef.current = false; lockTimeoutRef.current = null; }, PAGE_TURN_COOLDOWN_MS);
                    }
                }, PAGE_TURN_COOLDOWN_MS);
            } else {
                // if currently locked, queue the most recent intent
                queuedActionRef.current = action;
            }
        }

        touchStartX.current = null;
        touchStartY.current = null;
    }, []);

    if (!book) {
        return (
            <SafeAreaView className={`flex-1 justify-center items-center ${isLight ? 'bg-gray-50' : 'bg-black'}`}>
                <Text className="text-lg text-red-500 mb-4 font-semibold">Book not found</Text>
                <TouchableOpacity
                    onPress={() => router.back()}
                    className={`px-8 py-3 rounded-2xl ${isLight ? 'bg-gray-200' : 'bg-gray-800'}`}
                >
                    <Text className={`font-bold ${isLight ? 'text-black' : 'text-white'}`}>Go Back</Text>
                </TouchableOpacity>
            </SafeAreaView>
        );
    }

    return (
        <View className="flex-1" style={{ backgroundColor: isLight ? '#f9fafb' : '#000000' }}>
            <StatusBar barStyle={isLight ? 'dark-content' : 'light-content'} hidden={!showHeader} showHideTransition="slide" />

            {/* Immersive Header */}
            {showHeader && (
                <View
                    className="absolute top-0 left-0 right-0 z-20 pt-14 pb-4 px-6 flex-row items-center justify-between"
                    style={{
                        backgroundColor: isLight ? 'rgba(255,255,255,0.9)' : (isOLED ? '#000000' : 'rgba(0,0,0,0.95)'),
                        borderBottomWidth: isLight ? 0 : 1,
                        borderBottomColor: '#111827',
                        elevation: isLight ? 2 : 0,
                    }}
                >
                    <TouchableOpacity
                        onPress={() => router.back()}
                        className={`p-2 rounded-full ${isLight ? 'bg-gray-100' : 'bg-gray-800'}`}
                    >
                        <IconSymbol name="chevron.left" size={24} color={isLight ? '#000' : '#fff'} />
                    </TouchableOpacity>

                    <View className="flex-row items-center gap-2">
                        {book?.type === 'pdf' && (
                            <TouchableOpacity
                                onPress={cyclePdfScaleMode}
                                className={`px-3 py-2 rounded-full flex-row items-center gap-1 ${isLight ? 'bg-gray-100' : 'bg-gray-800'}`}
                            >
                                <IconSymbol name="aspectratio" size={16} color={isLight ? '#000' : '#fff'} />
                                <Text className={`font-bold text-xs uppercase ${isLight ? 'text-black' : 'text-white'}`}>
                                    {pdfScaleMode === 'auto' ? 'Auto' : pdfScaleMode === 'width' ? 'Width' : 'Page'}
                                </Text>
                            </TouchableOpacity>
                        )}

                        <TouchableOpacity
                            onPress={() => {
                                try {
                                    cycleTheme();
                                } catch (e) {
                                    console.error('Theme cycle error:', e);
                                }
                            }}
                            className={`px-3 py-2 rounded-full ${isLight ? 'bg-gray-100' : 'bg-gray-800'}`}
                        >
                            <Text className={`font-bold text-xs uppercase ${isLight ? 'text-black' : 'text-white'}`}>
                                {mode === 'light' ? 'Light' : mode === 'dark' ? 'Dark' : 'OLED'}
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={() => setShowFilter(true)}
                            className={`px-3 py-2 rounded-full flex-row items-center gap-1 ${isLight ? 'bg-gray-100' : 'bg-gray-800'}`}
                        >
                            <IconSymbol name="sun.max.fill" size={16} color={isLight ? '#000' : '#fff'} />
                            <Text className={`font-bold text-xs ${isLight ? 'text-black' : 'text-white'}`}>Filter</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            )}

            <Modal
                visible={showFilter}
                transparent
                animationType="slide"
                onRequestClose={() => setShowFilter(false)}
            >
                <View className="flex-1 justify-end bg-black/40">
                    <View className={`rounded-t-3xl border-t ${isLight ? 'bg-white border-gray-200' : 'bg-[#111111] border-gray-800'}`}>
                        <View className="px-5 pt-4 pb-2 flex-row items-center justify-between">
                            <Text className={`text-lg font-bold ${isLight ? 'text-black' : 'text-white'}`}>Screen filter</Text>
                            <TouchableOpacity onPress={() => setShowFilter(false)} className={`px-3 py-2 rounded-full ${isLight ? 'bg-gray-100' : 'bg-gray-800'}`}>
                                <Text className={`font-semibold ${isLight ? 'text-black' : 'text-white'}`}>Close</Text>
                            </TouchableOpacity>
                        </View>

                        <View className="px-5 pb-6">
                            <Text className={`mb-3 text-xs font-semibold uppercase tracking-[0.2em] ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>Brightness filter</Text>
                            <View className={`grid gap-2`}>
                                {([
                                    { label: 'None', value: 0 as const },
                                    { label: 'Light', value: 0.2 as const },
                                    { label: 'Medium', value: 0.35 as const },
                                    { label: 'Heavy', value: 0.5 as const }
                                ]).map((option) => (
                                    <TouchableOpacity
                                        key={option.value}
                                        onPress={() => { setFilterOpacity(option.value); setShowFilter(false); }}
                                        className={`rounded-lg py-3 px-4 ${filterOpacity === option.value ? (isLight ? 'bg-gray-200' : 'bg-gray-700') : (isLight ? 'bg-gray-100' : 'bg-gray-800')}`}
                                    >
                                        <Text className={`text-center font-semibold capitalize ${filterOpacity === option.value ? (isLight ? 'text-black' : 'text-white') : (isLight ? 'text-gray-600' : 'text-gray-300')}`}>
                                            {option.label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </View>
                    </View>
                </View>
            </Modal>

            {/* Main reader container */}
            <View
                className="flex-1"
                style={{ paddingTop: book?.type === 'pdf' ? 0 : (showHeader ? 90 : 0) }}
                onTouchStart={handleTouchStart}
                onTouchEnd={handleTouchEnd}
            >
                {book?.type === 'pdf' ? (
                    <PDFViewer
                        uri={book.uri}
                        initialPage={book.lastReadPosition}
                        scaleMode={pdfScaleMode}
                        isDarkMode={mode === 'dark'}
                        isOLEDMode={mode === 'oled'}
                        onSingleTap={() => setShowHeader(prev => !prev)}
                        onPageChange={(page, pages) => {
                            onProgressChange(page, pages);
                        }}
                    />
                ) : isReadiumAvailable ? (
                    <NativeReadiumViewer
                        uri={book.uri}
                        initialLocation={book.lastReadCfi}
                        onLocationChange={(cfi, progress, page, total) => {
                            navigationLockRef.current = false;
                            const previousTotal = totalPagesRef.current ?? null;
                            const resolvedTotal = (total && total > 1) ? total : (previousTotal && previousTotal > 1 ? previousTotal : (total && total > 0 ? total : null));
                            const resolvedPage = page || 1;
                            if (resolvedTotal) {
                                if (resolvedTotal !== previousTotal) {
                                    totalPagesRef.current = resolvedTotal;
                                    setTotalPages(resolvedTotal);
                                }
                                onProgressChange(resolvedPage, resolvedTotal, cfi);
                            } else {
                                onProgressChange(resolvedPage, 1, cfi);
                            }
                        }}
                        onTotalPages={(total) => {
                            const prev = totalPagesRef.current ?? null;
                            if (total && total > 1) {
                                if (prev !== total) {
                                    totalPagesRef.current = total;
                                    setTotalPages(total);
                                }
                            } else {
                                if (!prev || prev <= 1) {
                                    totalPagesRef.current = total || 1;
                                    setTotalPages(total || 1);
                                }
                            }
                        }}
                        onNavigationTimeout={() => {
                            navigationLockRef.current = false;
                            try { epubViewerRef.current?.requestStatus(); } catch {}
                        }}
                        fontSize={fontSize}
                        fontFamily={fontFamily}
                        theme={computedTheme}
                    />
                ) : isNativeFolioAvailable ? (
                    <NativeEPUBViewer
                        uri={book.uri}
                        initialLocation={book.lastReadCfi}
                        onLocationChange={(cfi, progress, page, total) => {
                            navigationLockRef.current = false;
                            const previousTotal = totalPagesRef.current ?? null;
                            const resolvedTotal = (total && total > 1) ? total : (previousTotal && previousTotal > 1 ? previousTotal : (total && total > 0 ? total : null));
                            const resolvedPage = page || 1;
                            if (resolvedTotal) {
                                if (resolvedTotal !== previousTotal) {
                                    totalPagesRef.current = resolvedTotal;
                                    setTotalPages(resolvedTotal);
                                }
                                onProgressChange(resolvedPage, resolvedTotal, cfi);
                            } else {
                                onProgressChange(resolvedPage, 1, cfi);
                            }
                        }}
                        onTotalPages={(total) => {
                            const prev = totalPagesRef.current ?? null;
                            if (total && total > 1) {
                                if (prev !== total) {
                                    totalPagesRef.current = total;
                                    setTotalPages(total);
                                }
                            } else {
                                if (!prev || prev <= 1) {
                                    totalPagesRef.current = total || 1;
                                    setTotalPages(total || 1);
                                }
                            }
                        }}
                        onNavigationTimeout={() => {
                            navigationLockRef.current = false;
                            try { epubViewerRef.current?.requestStatus(); } catch {}
                        }}
                        fontSize={fontSize}
                        fontFamily={fontFamily}
                        theme={computedTheme}
                    />
                ) : (
                    <EPUBViewer
                        ref={epubViewerRef}
                        uri={book.uri}
                        initialLocation={book.lastReadCfi}
                        onLocationChange={(cfi, progress, page, total) => {
                            const previousTotal = totalPagesRef.current ?? null;
                            const resolvedTotal = (total && total > 1) ? total : (previousTotal && previousTotal > 1 ? previousTotal : (total && total > 0 ? total : null));
                            const resolvedPage = page || 1;
                            navigationLockRef.current = false;
                            if (queuedActionRef.current && !navigationLockRef.current) {
                                const queued = queuedActionRef.current;
                                queuedActionRef.current = null;
                                navigationLockRef.current = true;
                                if (queued === 'next') epubViewerRef.current?.nextPage(); else epubViewerRef.current?.prevPage();
                                if (lockTimeoutRef.current) clearTimeout(lockTimeoutRef.current);
                                lockTimeoutRef.current = setTimeout(() => { navigationLockRef.current = false; lockTimeoutRef.current = null; }, PAGE_TURN_COOLDOWN_MS);
                            }
                            if (resolvedTotal) {
                                if (resolvedTotal !== previousTotal) {
                                    totalPagesRef.current = resolvedTotal;
                                    setTotalPages(resolvedTotal);
                                }
                                onProgressChange(resolvedPage, resolvedTotal, cfi);
                            } else {
                                onProgressChange(resolvedPage, 1, cfi);
                            }
                        }}
                        onTotalPages={(total) => {
                            const prev = totalPagesRef.current ?? null;
                            if (total && total > 1) {
                                if (prev !== total) {
                                    totalPagesRef.current = total;
                                    setTotalPages(total);
                                }
                            } else {
                                if (!prev || prev <= 1) {
                                    totalPagesRef.current = total || 1;
                                    setTotalPages(total || 1);
                                }
                            }
                            pageIndicatorVisibleRef.current = true;
                            setPageIndicatorVisible(true);
                            if (pageIndicatorTimerRef.current) clearTimeout(pageIndicatorTimerRef.current);
                            pageIndicatorTimerRef.current = setTimeout(() => {
                                pageIndicatorVisibleRef.current = false;
                                setPageIndicatorVisible(false);
                            }, 2000);
                        }}
                        onNavigationTimeout={() => {
                            navigationLockRef.current = false;
                            try { epubViewerRef.current?.requestStatus(); } catch {}
                            if (queuedActionRef.current && !navigationLockRef.current) {
                                const queued = queuedActionRef.current;
                                queuedActionRef.current = null;
                                navigationLockRef.current = true;
                                if (queued === 'next') epubViewerRef.current?.nextPage(); else epubViewerRef.current?.prevPage();
                                if (lockTimeoutRef.current) clearTimeout(lockTimeoutRef.current);
                                lockTimeoutRef.current = setTimeout(() => { navigationLockRef.current = false; lockTimeoutRef.current = null; }, PAGE_TURN_COOLDOWN_MS);
                            }
                        }}
                        fontSize={fontSize}
                        fontFamily={fontFamily}
                        theme={computedTheme}
                    />
                )}
                
                {/* Screen filter overlay */}
                {filterOpacity > 0 && (
                    <View
                        style={{
                            position: 'absolute',
                            top: 0,
                            left: 0,
                            right: 0,
                            bottom: 0,
                            backgroundColor: '#000000',
                            opacity: filterOpacity,
                            pointerEvents: 'none'
                        }}
                    />
                )}

                {/* PDF page indicator */}
                {book?.type === 'pdf' && hasMeaningfulPageCount && (showHeader || pageIndicatorVisible) && (
                    <View
                        pointerEvents="none"
                        className="absolute bottom-8 self-center z-10 px-4 py-1.5 rounded-full bg-black/70"
                    >
                        <Text className="text-white text-xs font-semibold">
                            {currentPage} / {totalPages}
                        </Text>
                    </View>
                )}
            </View>
        </View>
    );
}
