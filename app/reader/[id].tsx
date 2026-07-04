import { EPUBViewer, type EPUBViewerHandle } from '@/components/EPUBViewer';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { useKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StatusBar, Text, TouchableOpacity, TouchableWithoutFeedback, View } from 'react-native';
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
    const touchStartX = useRef<number | null>(null);
    const totalPagesRef = useRef<number | null>(null);
    
    const book = getBook(id);
    const isLight = mode === 'light';

    // Debounce progress updates
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const onProgressChange = useCallback((page: number, numPages: number, cfi?: string) => {
        if (!book?.id) return;

        const stableTotal = numPages > 0 ? numPages : totalPagesRef.current ?? 1;
        totalPagesRef.current = stableTotal;
        setTotalPages(stableTotal);
        setCurrentPage(Math.max(1, Math.min(stableTotal, page)));

        if (timerRef.current) {
            clearTimeout(timerRef.current);
        }

        timerRef.current = setTimeout(() => {
            updateBookProgress(book.id, Math.max(1, Math.min(stableTotal, page)), stableTotal, cfi);
        }, 1000);
    }, [book?.id, updateBookProgress]);

    const pdfSource = useMemo(() => ({
        uri: book?.uri,
        cache: true
    }), [book?.uri]);

    const pdfStyle = useMemo(() => ({
        flex: 1,
        backgroundColor: isLight ? '#f3f4f6' : '#171717',
    }), [isLight]);

    const handleTouchStart = useCallback((event: any) => {
        touchStartX.current = event.nativeEvent.locationX;
    }, []);

    const handleTouchEnd = useCallback((event: any) => {
        if (touchStartX.current === null) return;
        const deltaX = event.nativeEvent.locationX - touchStartX.current;
        if (Math.abs(deltaX) > 60) {
            if (deltaX < 0) {
                epubViewerRef.current?.nextPage();
            } else {
                epubViewerRef.current?.prevPage();
            }
        }
        touchStartX.current = null;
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
                    className={`absolute top-0 left-0 right-0 z-20 pt-14 pb-4 px-6 flex-row items-center ${isLight ? 'bg-white/90 shadow-sm' : 'bg-black/95 border-b border-gray-900'}`}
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

            {/* Page Indicator Overlay */}
            {totalPages && (
                <View 
                    style={{ bottom: 30, alignSelf: 'center' }}
                    className={`absolute z-20 px-4 py-2 rounded-full ${isLight ? 'bg-white/80 shadow-md' : 'bg-gray-900/80 shadow-lg border border-gray-800'}`}
                >
                    <Text className={`text-xs font-bold tracking-tight ${isLight ? 'text-gray-900' : 'text-gray-100'}`}>
                        {currentPage} <Text className="text-gray-500 font-medium">/ {totalPages}</Text>
                    </Text>
                </View>
            )}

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
                            enablePaging={false}
                            horizontal={false}
                            spacing={mode === 'oled' ? 4 : 12}
                            fitPolicy={0}
                            trustAllCerts={false}
                            renderActivityIndicator={() => <View />} 
                        />
                    </>
                ) : (
                    <TouchableWithoutFeedback onPress={() => setShowHeader(prev => !prev)}>
                        <View
                            className="flex-1"
                            onTouchStart={handleTouchStart}
                            onTouchEnd={handleTouchEnd}
                        >
                            <EPUBViewer
                                ref={epubViewerRef}
                                uri={book.uri}
                                initialLocation={book.lastReadCfi}
                                onLocationChange={(cfi, progress, page, total) => {
                                    const resolvedTotal = total || totalPagesRef.current || 1;
                                    const resolvedPage = page || 1;
                                    onProgressChange(resolvedPage, resolvedTotal, cfi);
                                }}
                                onTotalPages={(total) => {
                                    totalPagesRef.current = total;
                                    setTotalPages(total);
                                }}
                                fontSize={fontSize}
                                fontFamily={fontFamily}
                                theme={mode === 'dark' || mode === 'oled' ? 'dark' : (overlayMode === 'sepia' ? 'sepia' : 'light')}
                            />

                            <View pointerEvents="box-none" className="absolute inset-0 z-20">
                                <TouchableOpacity
                                    onPress={() => epubViewerRef.current?.prevPage()}
                                    className={`absolute left-3 top-1/2 rounded-full p-3 ${isLight ? 'bg-white/80' : 'bg-black/70'}`}
                                    style={{ transform: [{ translateY: -20 }] }}
                                >
                                    <IconSymbol name="chevron.left" size={22} color={isLight ? '#111827' : '#ffffff'} />
                                </TouchableOpacity>
                                <TouchableOpacity
                                    onPress={() => epubViewerRef.current?.nextPage()}
                                    className={`absolute right-3 top-1/2 rounded-full p-3 ${isLight ? 'bg-white/80' : 'bg-black/70'}`}
                                    style={{ transform: [{ translateY: -20 }] }}
                                >
                                    <IconSymbol name="chevron.right" size={22} color={isLight ? '#111827' : '#ffffff'} />
                                </TouchableOpacity>
                            </View>
                        </View>
                    </TouchableWithoutFeedback>
                )}
            </View>
        </View>
    );
}
