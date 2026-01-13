import { IconSymbol } from '@/components/ui/icon-symbol';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StatusBar, Text, TouchableOpacity, TouchableWithoutFeedback, View } from 'react-native';
import Pdf from 'react-native-pdf';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useBookStore } from '../../store/bookStore';
import { useThemeStore } from '../../store/themeStore';

export default function ReaderScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const { mode } = useThemeStore(); // Font settings apply effectively to EPUBs, keep simple for PDF
    const { getBook, updateBookProgress } = useBookStore();

    const [showHeader, setShowHeader] = useState(true);
    const book = getBook(id);
    const isLight = mode === 'light';

    const toggleHeader = useCallback(() => {
        setShowHeader(prev => !prev);
    }, []);

    const onPageChanged = useCallback((page: number, numberOfPages: number) => {
        if (book?.id) {
            updateBookProgress(book.id, page);
        }
    }, [book?.id, updateBookProgress]);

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
                    <Pdf
                        source={{ uri: book.uri, cache: true }}
                        page={book.lastReadPosition || 1}
                        style={{
                            flex: 1,
                            backgroundColor: isLight ? '#f9fafb' : '#000',
                        }}
                        onPageChanged={onPageChanged}
                        onPageSingleTap={toggleHeader}
                        enablePaging={true}
                        horizontal={false}
                        spacing={10}
                        trustAllCerts={false}
                    />
                ) : (
                    <TouchableWithoutFeedback onPress={toggleHeader}>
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
