import { IconSymbol } from '@/components/ui/icon-symbol';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StatusBar, Text, TouchableOpacity, TouchableWithoutFeedback, View } from 'react-native';
import Pdf from 'react-native-pdf';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useBookStore } from '../../store/bookStore';
import { useThemeStore } from '../../store/themeStore';

interface PDFViewerProps {
    source: any;
    page: number;
    style: any;
    onPageChanged: (page: number) => void;
    onToggleHeader: () => void;
    isLight: boolean;
}

const PDFViewer = memo(({ source, page, style, onPageChanged, onToggleHeader, isLight }: PDFViewerProps) => {
    // Use a ref for the initial page to prevent re-renders of the parent 
    // from resetting the PDF's internal state via the 'page' prop.
    const initialPage = useRef(page);

    return (
        <Pdf
            source={source}
            page={initialPage.current}
            style={style}
            onPageChanged={onPageChanged}
            onPageSingleTap={onToggleHeader}
            enablePaging={false}
            horizontal={false}
            spacing={12}
            fitPolicy={0}
            trustAllCerts={false}
            renderActivityIndicator={() => (
                <ActivityIndicator color={isLight ? '#000' : '#fff'} size="large" />
            )}
        />
    );
});

export default function ReaderScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const mode = useThemeStore(state => state.mode);
    const getBook = useBookStore(state => state.getBook);
    const updateBookProgress = useBookStore(state => state.updateBookProgress);

    const [showHeader, setShowHeader] = useState(true);
    const book = getBook(id);
    const isLight = mode === 'light';

    // Debounce progress updates to prevent excessive store writes and re-renders
    const timerRef = useRef<NodeJS.Timeout>(null);
    const onPageChanged = useCallback((page: number) => {
        if (!book?.id) return;

        if (timerRef.current) {
            clearTimeout(timerRef.current);
        }

        timerRef.current = setTimeout(() => {
            updateBookProgress(book.id, page);
        }, 1000); // 1 second debounce
    }, [book?.id, updateBookProgress]);

    const pdfSource = useMemo(() => ({
        uri: book?.uri,
        cache: true
    }), [book?.uri]);

    const pdfStyle = useMemo(() => ({
        flex: 1,
        backgroundColor: isLight ? '#d1d5db' : '#262626', // Use a slightly darker color for borders
    }), [isLight]);

    if (!book) {
        return (
            <SafeAreaView className={`flex-1 justify-center items-center ${isLight ? 'bg-gray-50' : 'bg-black'}`}>
                <Text className="text-lg text-red-500 mb-4">Book not found</Text>
                <TouchableOpacity
                    onPress={() => router.back()}
                    className={`px-6 py-3 rounded-lg ${isLight ? 'bg-gray-200' : 'bg-gray-800'}`}
                >
                    <Text className={isLight ? 'text-black' : 'text-white'}>Go Back</Text>
                </TouchableOpacity>
            </SafeAreaView>
        );
    }

    return (
        <View className={`flex-1 ${isLight ? 'bg-gray-50' : 'bg-black'}`}>
            <StatusBar hidden={!showHeader} showHideTransition="slide" />

            {/* Immersive Header */}
            {showHeader && (
                <View
                    className={`absolute top-0 left-0 right-0 z-20 pt-12 pb-4 px-4 flex-row items-center ${isLight ? 'bg-white/90 shadow-sm' : 'bg-black/90 border-b border-gray-800'}`}
                >
                    <TouchableOpacity
                        onPress={() => router.back()}
                        className={`p-2 rounded-full ${isLight ? 'bg-gray-100' : 'bg-gray-800'}`}
                    >
                        <IconSymbol name="chevron.left" size={24} color={isLight ? '#000' : '#fff'} />
                    </TouchableOpacity>

                    <Text
                        numberOfLines={1}
                        className={`flex-1 mx-4 text-center font-semibold text-lg ${isLight ? 'text-gray-900' : 'text-gray-100'}`}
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

            {/* Content Area */}
            <View className="flex-1 w-full h-full">
                {book.type === 'pdf' ? (
                    <PDFViewer
                        source={pdfSource}
                        page={book.lastReadPosition || 1}
                        style={pdfStyle}
                        onPageChanged={onPageChanged}
                        onToggleHeader={() => setShowHeader(prev => !prev)}
                        isLight={isLight}
                    />
                ) : (
                    <TouchableWithoutFeedback onPress={() => setShowHeader(prev => !prev)}>
                        <View className="flex-1 justify-center items-center p-8">
                            <IconSymbol name="book" size={64} color={isLight ? '#ccc' : '#444'} />
                            <Text className={`mt-4 text-center text-lg ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>
                                EPUB support coming soon
                            </Text>
                        </View>
                    </TouchableWithoutFeedback>
                )}
            </View>
        </View>
    );
}
