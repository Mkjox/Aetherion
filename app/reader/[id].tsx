import { EPUBViewer, type EPUBViewerHandle, type TocItem } from '@/components/EPUBViewer';
import NativeEPUBViewer, { isNativeFolioAvailable } from '@/components/NativeEPUBViewer';
import NativeReadiumViewer, { isReadiumAvailable } from '@/components/NativeReadiumViewer';
import { PDFViewer } from '@/components/PDFViewer';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Bookmark, useBookStore } from '@/store/bookStore';
import { router, useLocalSearchParams } from 'expo-router';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Image, Modal, StatusBar, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useThemeStore } from '../../store/themeStore';
import { getPdfPageThumbnail } from '@/utils/pageThumbnail';

const MemoizedEPUBViewer = memo(EPUBViewer);

export default function ReaderScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const { mode, fontSize, fontFamily, lineHeight, pageMargin, textAlign, overlayMode, pdfNightMode, filterOpacity, pdfScaleMode, keepAwake, imagePageNavigation, showPageThumbnail, setMode, setFilterOpacity, setPdfScaleMode } = useThemeStore();
    const getBook = useBookStore(state => state.getBook);
    const updateBookProgress = useBookStore(state => state.updateBookProgress);
    const addBookmarkAction = useBookStore(state => state.addBookmark);
    const removeBookmarkAction = useBookStore(state => state.removeBookmark);

    const [showHeader, setShowHeader] = useState(true);
    const [showFilter, setShowFilter] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [totalPages, setTotalPages] = useState<number | null>(null);
    const [currentPage, setCurrentPage] = useState<number>(1);
    const [readingProgress, setReadingProgress] = useState<number | null>(null);
    const epubViewerRef = useRef<EPUBViewerHandle>(null);
    const epubPreviewRef = useRef<EPUBViewerHandle>(null);
    const pdfViewerRef = useRef<any>(null);
    const navigationLockRef = useRef<boolean>(false);
    const lockTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const PAGE_TURN_COOLDOWN_MS = 400;
    const queuedActionRef = useRef<'next' | 'prev' | null>(null);
    const totalPagesRef = useRef<number | null>(null);
    const pageIndicatorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [showProgressHud, setShowProgressHud] = useState(false);
    const hasMeaningfulPageCount = (totalPages ?? 0) > 1;

    // TOC, Bookmarks, Search state
    const [showToc, setShowToc] = useState(false);
    const [tocItems, setTocItems] = useState<TocItem[]>([]);
    const [showBookmarks, setShowBookmarks] = useState(false);
    const [showSearch, setShowSearch] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [searchResults, setSearchResults] = useState<{ cfi: string; excerpt: string }[]>([]);
    const currentCfiRef = useRef<string | null>(null);
    const [scrubValue, setScrubValue] = useState(0);
    const [isScrubbingActive, setIsScrubbingActive] = useState(false);
    const [pdfPreviewUri, setPdfPreviewUri] = useState<string | null>(null);
    const [epubPreviewLocationsReady, setEpubPreviewLocationsReady] = useState(false);
    const [epubPreviewPageReady, setEpubPreviewPageReady] = useState(false);
    const [pdfMarginCrop, setPdfMarginCrop] = useState(8);
    const flatTocItems = useMemo(() => {
        const result: TocItem[] = [];
        const addItems = (items: TocItem[]) => {
            items.forEach(item => {
                result.push(item);
                if (item.subitems?.length) addItems(item.subitems);
            });
        };
        addItems(tocItems);
        return result;
    }, [tocItems]);
    const isScrubbing = useRef(false);
    const scrubValueRef = useRef(1);
    
    const book = getBook(id);
    const isLight = mode === 'light';
    const isOLED = mode === 'oled';

    useEffect(() => {
        if (!isScrubbingActive || !epubPreviewLocationsReady || book?.type !== 'epub' || !totalPages) return;
        const timer = setTimeout(() => {
            const percentage = (scrubValue - 1) / Math.max(1, totalPages - 1);
            epubPreviewRef.current?.goToPercentage(percentage);
        }, 80);
        return () => clearTimeout(timer);
    }, [book?.type, epubPreviewLocationsReady, isScrubbingActive, scrubValue, totalPages]);

    useEffect(() => {
        setEpubPreviewLocationsReady(false);
        setEpubPreviewPageReady(false);
    }, [book?.uri, showPageThumbnail]);

    useEffect(() => {
        if (!showPageThumbnail || book?.type !== 'pdf') {
            setPdfPreviewUri(null);
            return;
        }

        const page = Math.max(1, Math.round(isScrubbingActive ? scrubValue : currentPage));
        let cancelled = false;
        const timer = setTimeout(() => {
            getPdfPageThumbnail(book.id, book.uri, page)
                .then((uri) => {
                    if (!cancelled) setPdfPreviewUri(uri);
                })
                .catch((error: unknown) => {
                    if (!cancelled) {
                        console.warn(`Could not render PDF page ${page} preview:`, error);
                        setPdfPreviewUri(null);
                    }
                });
        }, 120);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [book?.id, book?.type, book?.uri, currentPage, isScrubbingActive, scrubValue, showPageThumbnail]);

    const handleEpubPreviewTotalPages = useCallback((previewTotal: number) => {
        if (previewTotal > 1) setEpubPreviewLocationsReady(true);
    }, []);

    const handleEpubPreviewLocationChange = useCallback((_cfi: string, _progress: number, page?: number) => {
        if (page !== undefined && Math.abs(Math.round(page) - Math.round(scrubValueRef.current)) <= 1) {
            setEpubPreviewPageReady(true);
        }
    }, []);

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
    }, [book?.id, updateBookProgress]);

    const handleReaderSingleTap = useCallback(() => {
        setShowHeader((visible) => !visible);
        setShowProgressHud(true);
        if (pageIndicatorTimerRef.current) clearTimeout(pageIndicatorTimerRef.current);
        pageIndicatorTimerRef.current = setTimeout(() => {
            setShowProgressHud(false);
            pageIndicatorTimerRef.current = null;
        }, 2000);
    }, []);

    const handleReaderDoubleTap = useCallback(() => {
        setShowHeader((visible) => !visible);
        setShowProgressHud(false);
        if (pageIndicatorTimerRef.current) {
            clearTimeout(pageIndicatorTimerRef.current);
            pageIndicatorTimerRef.current = null;
        }
    }, []);

    // cleanup timers on unmount
    useEffect(() => {
        return () => {
            if (timerRef.current) clearTimeout(timerRef.current);
            if (pageIndicatorTimerRef.current) clearTimeout(pageIndicatorTimerRef.current);
            navigationLockRef.current = false;
            if (lockTimeoutRef.current) clearTimeout(lockTimeoutRef.current);
        };
    }, []);

    // Keep screen awake while reading
    useEffect(() => {
        if (keepAwake) {
            activateKeepAwakeAsync('reader').catch(() => {});
        }
        return () => {
            deactivateKeepAwake('reader');
        };
    }, [keepAwake]);

    // Bookmark helpers
    const isCurrentPageBookmarked = useMemo(() => {
        if (!book?.bookmarks) return false;
        if (book.type === 'epub' && currentCfiRef.current) {
            return book.bookmarks.some(bm => bm.cfi === currentCfiRef.current);
        }
        return book.bookmarks.some(bm => bm.position === currentPage);
    }, [book?.bookmarks, book?.type, currentPage]);

    const toggleBookmark = useCallback(() => {
        if (!book) return;
        if (book.type === 'epub' && currentCfiRef.current) {
            const existing = book.bookmarks?.find(bm => bm.cfi === currentCfiRef.current);
            if (existing) {
                removeBookmarkAction(book.id, existing.id);
            } else {
                const pct = readingProgress ?? 0;
                const bm: Bookmark = {
                    id: Date.now().toString(),
                    label: `Page ${currentPage}`,
                    position: currentPage,
                    cfi: currentCfiRef.current,
                    percentage: pct,
                    createdAt: Date.now(),
                };
                addBookmarkAction(book.id, bm);
            }
        } else {
            const existing = book.bookmarks?.find(bm => bm.position === currentPage);
            if (existing) {
                removeBookmarkAction(book.id, existing.id);
            } else {
                const pct = totalPages ? currentPage / totalPages : 0;
                const bm: Bookmark = {
                    id: Date.now().toString(),
                    label: `Page ${currentPage}`,
                    position: currentPage,
                    percentage: pct,
                    createdAt: Date.now(),
                };
                addBookmarkAction(book.id, bm);
            }
        }
    }, [book, currentPage, totalPages, readingProgress, addBookmarkAction, removeBookmarkAction]);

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
        void isLoading;
        void setIsLoading;
        void pdfSource;
        void pdfStyle;
    }, [pdfNightMode, isLoading, setIsLoading, pdfSource, pdfStyle]);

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
        <View className="flex-1" style={{ backgroundColor: isLight ? '#f9fafb' : (isOLED ? '#000000' : '#171717') }}>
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
                        {/* TOC Button */}
                        <TouchableOpacity
                            onPress={() => {
                                epubViewerRef.current?.requestToc();
                                setShowToc(true);
                            }}
                            accessibilityLabel="Table of Contents"
                            className={`p-2 rounded-full ${isLight ? 'bg-gray-100' : 'bg-gray-800'}`}
                        >
                            <IconSymbol name="list.bullet" size={20} color={isLight ? '#000' : '#fff'} />
                        </TouchableOpacity>

                        {/* Search Button (EPUB only) */}
                        {book?.type === 'epub' && (
                            <TouchableOpacity
                                onPress={() => setShowSearch(true)}
                                accessibilityLabel="Search in book"
                                className={`p-2 rounded-full ${isLight ? 'bg-gray-100' : 'bg-gray-800'}`}
                            >
                                <IconSymbol name="magnifyingglass" size={20} color={isLight ? '#000' : '#fff'} />
                            </TouchableOpacity>
                        )}

                        {/* Bookmark Toggle */}
                        <TouchableOpacity
                            onPress={toggleBookmark}
                            onLongPress={() => setShowBookmarks(true)}
                            accessibilityLabel={isCurrentPageBookmarked ? 'Remove bookmark' : 'Add bookmark'}
                            className={`p-2 rounded-full ${isLight ? 'bg-gray-100' : 'bg-gray-800'}`}
                        >
                            <IconSymbol
                                name={isCurrentPageBookmarked ? 'bookmark.fill' : 'bookmark'}
                                size={20}
                                color={isCurrentPageBookmarked ? '#F59E0B' : (isLight ? '#000' : '#fff')}
                            />
                        </TouchableOpacity>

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

                        <TouchableOpacity
                            onPress={() => router.push('/modal')}
                            accessibilityLabel="Reader Settings"
                            className={`p-2 rounded-full ${isLight ? 'bg-gray-100' : 'bg-gray-800'}`}
                        >
                            <IconSymbol name="gear" size={20} color={isLight ? '#000' : '#fff'} />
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
                            {book.type === 'pdf' && (
                                <View className="mt-5">
                                    <Text className={`mb-3 text-xs font-semibold uppercase tracking-[0.2em] ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>Page margin crop</Text>
                                    <View className="flex-row gap-2">
                                        {[0, 8, 16, 24].map(value => (
                                            <TouchableOpacity
                                                key={value}
                                                onPress={() => setPdfMarginCrop(value)}
                                                className={`flex-1 py-3 rounded-lg ${pdfMarginCrop === value ? (isLight ? 'bg-gray-200' : 'bg-gray-700') : (isLight ? 'bg-gray-100' : 'bg-gray-800')}`}
                                            >
                                                <Text className={`text-center font-semibold ${isLight ? 'text-black' : 'text-white'}`}>{value === 0 ? 'None' : value}</Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                </View>
                            )}
                        </View>
                    </View>
                </View>
            </Modal>

            {/* Table of Contents */}
            <Modal visible={showToc} animationType="slide" onRequestClose={() => setShowToc(false)}>
                <SafeAreaView className={`flex-1 ${isLight ? 'bg-white' : 'bg-[#111111]'}`}>
                    <View className="px-5 py-4 flex-row justify-between items-center">
                        <Text className={`text-xl font-bold ${isLight ? 'text-black' : 'text-white'}`}>
                            {book.type === 'epub' ? 'Table of Contents' : 'PDF Outline'}
                        </Text>
                        <TouchableOpacity onPress={() => setShowToc(false)} className={`px-3 py-2 rounded-full ${isLight ? 'bg-gray-100' : 'bg-gray-800'}`}>
                            <Text className={isLight ? 'text-black' : 'text-white'}>Close</Text>
                        </TouchableOpacity>
                    </View>
                    {book.type === 'pdf' ? (
                        <View className="flex-1 justify-center items-center px-8">
                            <IconSymbol name="list.bullet" size={44} color={isLight ? '#9CA3AF' : '#555'} />
                            <Text className={`mt-4 text-center ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>
                                PDF outlines are not exposed by the current PDF renderer.
                            </Text>
                        </View>
                    ) : (
                        <FlatList
                            data={flatTocItems}
                            keyExtractor={(item, index) => `${item.href}-${index}`}
                            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
                            ListEmptyComponent={<Text className={`text-center mt-12 ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>Loading chapters...</Text>}
                            renderItem={({ item }) => (
                                <TouchableOpacity
                                    onPress={() => {
                                        epubViewerRef.current?.goToHref(item.href);
                                        setShowToc(false);
                                    }}
                                    className={`py-4 px-3 border-b ${isLight ? 'border-gray-100' : 'border-gray-900'}`}
                                >
                                    <Text className={`font-semibold ${isLight ? 'text-black' : 'text-white'}`}>{item.label || item.href}</Text>
                                </TouchableOpacity>
                            )}
                        />
                    )}
                </SafeAreaView>
            </Modal>

            {/* Bookmarks */}
            <Modal visible={showBookmarks} animationType="slide" onRequestClose={() => setShowBookmarks(false)}>
                <SafeAreaView className={`flex-1 ${isLight ? 'bg-white' : 'bg-[#111111]'}`}>
                    <View className="px-5 py-4 flex-row justify-between items-center">
                        <Text className={`text-xl font-bold ${isLight ? 'text-black' : 'text-white'}`}>Bookmarks</Text>
                        <TouchableOpacity onPress={() => setShowBookmarks(false)} className={`px-3 py-2 rounded-full ${isLight ? 'bg-gray-100' : 'bg-gray-800'}`}>
                            <Text className={isLight ? 'text-black' : 'text-white'}>Close</Text>
                        </TouchableOpacity>
                    </View>
                    <FlatList
                        data={book.bookmarks || []}
                        keyExtractor={(item) => item.id}
                        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
                        ListEmptyComponent={<Text className={`text-center mt-12 ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>No bookmarks yet</Text>}
                        renderItem={({ item }) => (
                            <View className={`mb-3 p-4 rounded-2xl flex-row items-center justify-between ${isLight ? 'bg-gray-100' : 'bg-gray-900'}`}>
                                <TouchableOpacity
                                    className="flex-1"
                                    onPress={() => {
                                        if (item.cfi) epubViewerRef.current?.goToLocation(item.cfi);
                                        else if (book.type === 'pdf') pdfViewerRef.current?.goToPage(item.position);
                                        setShowBookmarks(false);
                                    }}
                                >
                                    <Text className={`font-bold ${isLight ? 'text-black' : 'text-white'}`}>{item.label}</Text>
                                    <Text className="text-xs text-gray-500 mt-1">{Math.round(item.percentage * 100)}%</Text>
                                </TouchableOpacity>
                                <TouchableOpacity onPress={() => removeBookmarkAction(book.id, item.id)} className="p-2">
                                    <IconSymbol name="trash" size={18} color="#EF4444" />
                                </TouchableOpacity>
                            </View>
                        )}
                    />
                </SafeAreaView>
            </Modal>

            {/* In-book search */}
            <Modal visible={showSearch} animationType="slide" onRequestClose={() => setShowSearch(false)}>
                <SafeAreaView className={`flex-1 ${isLight ? 'bg-white' : 'bg-[#111111]'}`}>
                    <View className="px-5 py-4 flex-row items-center gap-3">
                        <TextInput
                            value={searchQuery}
                            onChangeText={setSearchQuery}
                            onSubmitEditing={() => epubViewerRef.current?.searchText(searchQuery)}
                            placeholder="Search this book"
                            placeholderTextColor={isLight ? '#9CA3AF' : '#777'}
                            className={`flex-1 px-4 py-3 rounded-xl ${isLight ? 'bg-gray-100 text-black' : 'bg-gray-900 text-white'}`}
                            returnKeyType="search"
                        />
                        <TouchableOpacity onPress={() => setShowSearch(false)} className={`px-3 py-3 rounded-xl ${isLight ? 'bg-gray-100' : 'bg-gray-800'}`}>
                            <Text className={isLight ? 'text-black' : 'text-white'}>Close</Text>
                        </TouchableOpacity>
                    </View>
                    <FlatList
                        data={searchResults}
                        keyExtractor={(item, index) => `${item.cfi}-${index}`}
                        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
                        ListEmptyComponent={<Text className={`text-center mt-12 ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>Enter a word or phrase</Text>}
                        renderItem={({ item }) => (
                            <TouchableOpacity
                                onPress={() => {
                                    epubViewerRef.current?.goToLocation(item.cfi);
                                    setShowSearch(false);
                                }}
                                className={`mb-3 p-4 rounded-2xl ${isLight ? 'bg-gray-100' : 'bg-gray-900'}`}
                            >
                                <Text className={isLight ? 'text-black' : 'text-white'} numberOfLines={3}>{item.excerpt}</Text>
                            </TouchableOpacity>
                        )}
                    />
                </SafeAreaView>
            </Modal>

            {/* Main reader container */}
            <View className="flex-1">
                {book?.type === 'pdf' ? (
                    <PDFViewer
                        ref={pdfViewerRef}
                        uri={book.uri}
                        initialPage={book.lastReadPosition}
                        scaleMode={pdfScaleMode}
                        isDarkMode={mode === 'dark'}
                        isOLEDMode={mode === 'oled'}
                        nightMode={pdfNightMode}
                        marginCrop={pdfMarginCrop}
                        onSingleTap={handleReaderSingleTap}
                        onDoubleTap={handleReaderDoubleTap}
                        onPageChange={(page, pages) => {
                            onProgressChange(page, pages);
                        }}
                    />
                ) : isReadiumAvailable ? (
                    <NativeReadiumViewer
                        uri={book.uri}
                        initialLocation={book.lastReadCfi}
                        onLocationChange={(cfi, progress, page, total) => {
                            currentCfiRef.current = cfi;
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
                            currentCfiRef.current = cfi;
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
                        onSingleTap={handleReaderSingleTap}
                        onDoubleTap={handleReaderDoubleTap}
                        onTocReady={(items) => setTocItems(items)}
                        onSearchResults={(results) => setSearchResults(results)}
                        onLocationChange={(cfi, progress, page, total) => {
                            currentCfiRef.current = cfi;
                            if (typeof progress === 'number' && !Number.isNaN(progress)) {
                                setReadingProgress(Math.max(0, Math.min(1, progress)));
                            }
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
                        lineHeight={lineHeight}
                        pageMargin={pageMargin}
                        textAlign={textAlign}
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

                {showPageThumbnail && (
                    <View
                        pointerEvents="none"
                        style={{
                            position: 'absolute',
                            left: 0,
                            right: 0,
                            bottom: 108,
                            alignItems: 'center',
                            opacity: isScrubbingActive && (book.type === 'pdf' ? Boolean(pdfPreviewUri) : epubPreviewPageReady) ? 1 : 0,
                            zIndex: 30,
                        }}
                    >
                        <View
                            className="overflow-hidden rounded-xl border border-white/40 bg-white"
                            style={{ width: 96, height: 128 }}
                        >
                            {book.type === 'pdf' ? (
                                pdfPreviewUri ? (
                                    <Image
                                        source={{ uri: pdfPreviewUri }}
                                        resizeMode="contain"
                                        style={{ flex: 1 }}
                                    />
                                ) : null
                            ) : (
                                <MemoizedEPUBViewer
                                    ref={epubPreviewRef}
                                    uri={book.uri}
                                    fontSize={Math.max(4, Math.min(7, fontSize * 0.35))}
                                    fontFamily={fontFamily}
                                    lineHeight={1.1}
                                    pageMargin={1}
                                    textAlign={textAlign}
                                    theme={computedTheme}
                                    onTotalPages={handleEpubPreviewTotalPages}
                                    onLocationChange={handleEpubPreviewLocationChange}
                                />
                            )}
                        </View>
                        <Text className="text-white text-[11px] font-semibold mt-1">
                            Page {Math.round(isScrubbingActive ? scrubValue : currentPage)}
                        </Text>
                    </View>
                )}

                {/* Bottom reading progress HUD (shown when middle-tapped or briefly on page change) */}
                {(showProgressHud || isScrubbingActive) && (() => {
                    const computedPct =
                        book?.type === 'epub' && readingProgress !== null
                            ? Math.round(readingProgress * 100)
                            : hasMeaningfulPageCount && totalPages
                                ? Math.round((currentPage / totalPages) * 100)
                                : null;
                    if (computedPct === null && !hasMeaningfulPageCount) return null;
                    return (
                        <View
                            className="absolute bottom-8 left-6 right-6 z-20 px-4 py-2 rounded-2xl bg-black/80"
                        >
                            <Text className="text-white text-xs font-semibold text-center mb-1">
                                {computedPct !== null ? `${computedPct}%` : ''}
                                {computedPct !== null && hasMeaningfulPageCount ? '  •  ' : ''}
                                {hasMeaningfulPageCount ? `${currentPage} / ${totalPages}` : ''}
                            </Text>
                            {imagePageNavigation && hasMeaningfulPageCount && (
                                <Slider
                                    value={isScrubbing.current ? scrubValue : currentPage}
                                    minimumValue={1}
                                    maximumValue={Math.max(1, totalPages || 1)}
                                    step={1}
                                    minimumTrackTintColor="#6366f1"
                                    maximumTrackTintColor="#6b7280"
                                    thumbTintColor="#ffffff"
                                    onSlidingStart={() => {
                                        isScrubbing.current = true;
                                        scrubValueRef.current = currentPage;
                                        setScrubValue(currentPage);
                                        setIsScrubbingActive(true);
                                        setEpubPreviewPageReady(false);
                                    }}
                                    onValueChange={(value) => {
                                        isScrubbing.current = true;
                                        scrubValueRef.current = value;
                                        setScrubValue(value);
                                        setIsScrubbingActive(true);
                                    }}
                                    onSlidingComplete={(value) => {
                                        if (book.type === 'epub') {
                                            epubViewerRef.current?.goToPercentage((value - 1) / Math.max(1, (totalPages || 1) - 1));
                                        } else {
                                            pdfViewerRef.current?.goToPage(value);
                                        }
                                        isScrubbing.current = false;
                                        setIsScrubbingActive(false);
                                        setEpubPreviewPageReady(false);
                                    }}
                                />
                            )}
                        </View>
                    );
                })()}
            </View>
        </View>
    );
}
