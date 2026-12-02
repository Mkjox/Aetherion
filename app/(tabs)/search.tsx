import { IconSymbol } from '@/components/ui/icon-symbol';
import { Book, useBookStore } from '@/store/bookStore';
import { useThemeStore } from '@/store/themeStore';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Dimensions, FlatList, Image, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width } = Dimensions.get('window');
const COLUMN_COUNT = 2;
const GAP = 16;
const ITEM_WIDTH = (width - (GAP * (COLUMN_COUNT + 1))) / COLUMN_COUNT;

// Helper to generate consistent gradients/colors (reused from Library for consistency)
const getBookColor = (id: string) => {
    const colors = [
        ['#FF9A9E', '#FECFEF'], ['#a18cd1', '#fbc2eb'], ['#84fab0', '#8fd3f4'],
        ['#e0c3fc', '#8ec5fc'], ['#f093fb', '#f5576c'], ['#4facfe', '#00f2fe'],
        ['#43e97b', '#38f9d7'], ['#fa709a', '#fee140'],
    ];
    let hash = 0;
    for (let i = 0; i < id.length; i++) hash = id.charCodeAt(i) + ((hash << 5) - hash);
    return colors[Math.abs(hash) % colors.length];
};

export default function SearchScreen() {
    const { mode } = useThemeStore();
    const { books } = useBookStore();
    const [searchQuery, setSearchQuery] = useState('');

    const filteredBooks = useMemo(() => {
        if (!searchQuery.trim()) return [];
        return books.filter(book => 
            book.name.toLowerCase().includes(searchQuery.toLowerCase())
        );
    }, [books, searchQuery]);

    const renderBook = ({ item }: { item: Book }) => {
        const [primaryColor, secondaryColor] = getBookColor(item.id);
        const progress = item.totalPageCount ? (item.lastReadPosition || 1) / item.totalPageCount : 0;

        return (
            <TouchableOpacity
                onPress={() => router.push(`/reader/${item.id}`)}
                className="mb-6"
                style={{ width: ITEM_WIDTH }}
            >
                <View
                    style={{
                        height: ITEM_WIDTH * 1.5,
                        backgroundColor: primaryColor,
                        borderRadius: 16,
                        marginBottom: 10,
                        justifyContent: 'center',
                        alignItems: 'center',
                        overflow: 'hidden',
                        position: 'relative'
                    }}
                    className="shadow-lg"
                >
                    {item.coverUri ? (
                        <Image
                            source={{ uri: item.coverUri }}
                            style={{ width: '100%', height: '100%' }}
                            resizeMode="cover"
                        />
                    ) : (
                        <>
                            <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,0.1)' }} />
                            <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '40%', backgroundColor: secondaryColor, opacity: 0.6 }} />
                            <Text className="text-6xl font-serif text-white opacity-90 font-bold">{item.name.charAt(0).toUpperCase()}</Text>
                        </>
                    )}
                    
                    {progress > 0 && (
                        <View className="absolute bottom-0 left-0 right-0 h-1.5 bg-black/20">
                            <View className="h-full bg-white/80" style={{ width: `${Math.min(100, progress * 100)}%` }} />
                        </View>
                    )}
                </View>
                <Text className={`font-bold text-base leading-5 mb-1 ${mode === 'light' ? 'text-gray-900' : 'text-gray-100'}`} numberOfLines={1}>
                    {item.name}
                </Text>
            </TouchableOpacity>
        );
    };

    return (
        <SafeAreaView className={`flex-1 ${mode === 'light' ? 'bg-gray-50' : 'bg-[#0a0a0a]'}`} edges={['top', 'left', 'right']}>
            <View className="flex-1 px-4">
                <Text className={`text-4xl font-black tracking-tighter py-6 ${mode === 'light' ? 'text-gray-900' : 'text-white'}`}>
                    Search
                </Text>
                
                <View className={`flex-row items-center ${mode === 'light' ? 'bg-white shadow-sm' : 'bg-gray-900'} rounded-2xl px-4 py-3 mb-6`}>
                    <IconSymbol name="magnifyingglass" size={20} color={mode === 'light' ? '#6B7280' : '#9CA3AF'} />
                    <TextInput
                        placeholder="Search your library..."
                        placeholderTextColor={mode === 'light' ? '#9CA3AF' : '#6B7280'}
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                        autoFocus={true}
                        className={`flex-1 ml-3 ${mode === 'light' ? 'text-black' : 'text-white'} text-lg font-medium`}
                    />
                    {searchQuery.length > 0 && (
                        <TouchableOpacity onPress={() => setSearchQuery('')}>
                            <IconSymbol name="xmark.circle.fill" size={20} color="#9CA3AF" />
                        </TouchableOpacity>
                    )}
                </View>

                {searchQuery.length > 0 && filteredBooks.length === 0 ? (
                    <View className="flex-1 justify-center items-center pb-20">
                        <IconSymbol name="questionmark.circle" size={48} color="#9CA3AF" />
                        <Text className={`text-lg mt-4 font-semibold ${mode === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
                            No books found for "{searchQuery}"
                        </Text>
                    </View>
                ) : (
                    <FlatList
                        data={filteredBooks}
                        keyExtractor={(item) => item.id}
                        renderItem={renderBook}
                        numColumns={COLUMN_COUNT}
                        columnWrapperStyle={{ gap: GAP }}
                        contentContainerStyle={{ paddingBottom: 40 }}
                        showsVerticalScrollIndicator={false}
                        ListEmptyComponent={() => (
                            <View className="flex-1 justify-center items-center py-20">
                                <Text className={`text-center px-12 leading-6 ${mode === 'light' ? 'text-gray-400' : 'text-gray-500'}`}>
                                    Start typing to search your books...
                                </Text>
                            </View>
                        )}
                    />
                )}
            </View>
        </SafeAreaView>
    );
}

