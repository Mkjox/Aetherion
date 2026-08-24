import { EPUBViewer, type EPUBViewerHandle } from '@/components/EPUBViewer';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { useKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StatusBar, Text, TouchableOpacity, View } from 'react-native';
import Pdf from 'react-native-pdf';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useBookStore } from '../../store/bookStore';
import { useThemeStore } from '../../store/themeStore';

export default function ReaderScreen() {
    useKeepAwake();
    const { id } = useLocalSearchParams<{ id: string }>();
    const { mode, fontSize, fontFamily, overlayMode, pdfNightMode } = useThemeStore();
    const getBook = useBookStore(state => state.getBook);
    const updateBookProgress = useBookStore(state => state.updateBookProgress);

    const [showHeader, setShowHeader] = useState(true);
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
        <View className={`flex-1 ${isLight ? 'bg-gray-50' : 'bg-black'}`}>
            <StatusBar barStyle={isLight ? 'dark-content' : 'light-content'} hidden={!showHeader} showHideTransition="slide" />

            {/* Immersive Header */}
            {showHeader && (
                <View
                    className={`absolute top-0 left-0 right-0 z-20 pt-14 pb-4 px-6 flex-row items-center ${isLight ? 'bg-white/90 shadow-sm' : (isOLED ? 'bg-black border-b border-gray-900' : 'bg-black/95 border-b border-gray-900')}`}
                >
                    <TouchableOpacity
                        onPress={() => router.back()}
                        className={`p-2 rounded-full ${isLight ? 'bg-gray-100' : 'bg-gray-800'}`}
                    >
                        <IconSymbol name="chevron.left" size={24} color={isLight ? '#000' : '#fff'} />
                    </TouchableOpacity>

                    <Text
                        numberOfLines={1}
                        className={`flex-1 mx-4 text-center font-bold text-lg ${isLight ? 'text-gray-900' : 'text-gray-100'}`}
                    >
                        {book.name}
                    </Text>

                    <TouchableOpacity
                        onPress={() => router.push('/modal')}
                        className={`p-2 rounded-full ${isLight ? 'bg-gray-100' : 'bg-gray-800'}`}
                    >
                        <IconSymbol name="gear" size={24} color={isLight ? '#000' : '#fff'} />
                    </TouchableOpacity>
                </View>
            )}

            {/* Page Indicator Overlay disabled */}

            {/* Reading Comfort Overlays */}
            {overlayMode === 'sepia' && (
                <View 
                    pointerEvents="none" 
                    className="absolute inset-0 z-30 bg-[#f4ecd8]/20" 
                />
            )}
            {overlayMode === 'dim' && (
                <View 
                    pointerEvents="none" 
                    className="absolute inset-0 z-30 bg-black/30" 
                />
            )}

            {/* Content Area */}
            <View className="flex-1 w-full h-full relative">
                {/* Night Mode Overlay for PDF since true invert is not natively supported */}
                {book.type === 'pdf' && pdfNightMode && (
                    <View 
                        pointerEvents="none" 
                        className="absolute inset-0 z-20 bg-black/50" 
                    />
                )}
                
                {book.type === 'pdf' ? (
                    <>
                        {isLoading && (
                            <View className="absolute inset-0 z-10 justify-center items-center">
                                <ActivityIndicator color="#3B82F6" size="large" />
                            </View>
                        )}
                        <Pdf
                            source={pdfSource}
                            page={book.lastReadPosition || 1}
                            style={pdfStyle}
                            onLoadComplete={(numPages) => {
                                setTotalPages(numPages);
                                setIsLoading(false);
                            }}
                            onPageChanged={(page, numPages) => onProgressChange(page, numPages)}
                            onPageSingleTap={() => setShowHeader(prev => !prev)}
                            enablePaging={true}
                            horizontal={true}
                            spacing={mode === 'oled' ? 4 : 12}
                            fitPolicy={0}
                            trustAllCerts={false}
                            renderActivityIndicator={() => <View />} 
                        />
                    </>
                ) : (
                    <View
                        className="flex-1"
                        style={{ paddingTop: showHeader ? 90 : 0 }}
                        onTouchStart={handleTouchStart}
                        onTouchEnd={handleTouchEnd}
                    >
                        <EPUBViewer
                            ref={epubViewerRef}
                            uri={book.uri}
                            initialLocation={book.lastReadCfi}
                            onLocationChange={(cfi, progress, page, total) => {
                                const previousTotal = totalPagesRef.current ?? null;
                                const resolvedTotal = (total && total > 1) ? total : (previousTotal && previousTotal > 1 ? previousTotal : (total && total > 0 ? total : null));
                                const resolvedPage = page || 1;
                                // clear navigation lock when we get an actual location update
                                navigationLockRef.current = false;
                                // if a swipe was queued while locked, perform it now
                                if (queuedActionRef.current && !navigationLockRef.current) {
                                    const queued = queuedActionRef.current;
                                    queuedActionRef.current = null;
                                    navigationLockRef.current = true;
                                    if (queued === 'next') epubViewerRef.current?.nextPage(); else epubViewerRef.current?.prevPage();
                                    if (lockTimeoutRef.current) clearTimeout(lockTimeoutRef.current);
                                    lockTimeoutRef.current = setTimeout(() => { navigationLockRef.current = false; lockTimeoutRef.current = null; }, PAGE_TURN_COOLDOWN_MS);
                                }
                                if (resolvedTotal) {
                                    // ensure we persist meaningful totals
                                    if (resolvedTotal !== previousTotal) {
                                        totalPagesRef.current = resolvedTotal;
                                        setTotalPages(resolvedTotal);
                                    }
                                    onProgressChange(resolvedPage, resolvedTotal, cfi);
                                } else {
                                    // no meaningful total yet; still update page based on 1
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
                                    // ignore spurious total=1 if we previously had a meaningful total
                                    if (!prev || prev <= 1) {
                                        totalPagesRef.current = total || 1;
                                        setTotalPages(total || 1);
                                    }
                                }
                                // briefly show indicator when totals change
                                pageIndicatorVisibleRef.current = true;
                                setPageIndicatorVisible(true);
                                if (pageIndicatorTimerRef.current) clearTimeout(pageIndicatorTimerRef.current);
                                pageIndicatorTimerRef.current = setTimeout(() => {
                                    pageIndicatorVisibleRef.current = false;
                                    setPageIndicatorVisible(false);
                                }, 2000);
                            }}
                            onNavigationTimeout={() => {
                                // clear navigation lock and ask webview for status
                                navigationLockRef.current = false;
                                try { epubViewerRef.current?.requestStatus(); } catch {}
                                // if a swipe was queued while locked, perform it now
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
                            theme={mode === 'dark' ? 'dark' : (mode === 'oled' ? 'oled' : (overlayMode === 'sepia' ? 'sepia' : 'light'))}
                        />
                    </View>
                )}
            </View>
        </View>
    );
}
