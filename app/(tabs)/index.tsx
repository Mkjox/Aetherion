import { BookOptionsSheet } from '@/components/BookOptionsSheet';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Book, useBookStore } from '@/store/bookStore';
import { useThemeStore } from '@/store/themeStore';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Alert, Dimensions, FlatList, Pressable, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width } = Dimensions.get('window');
const COLUMN_COUNT = 2;
const GAP = 16;
const ITEM_WIDTH = (width - (GAP * (COLUMN_COUNT + 1))) / COLUMN_COUNT;

// Helper to generate consistent gradients/colors based on string
const getBookColor = (id: string) => {
  const colors = [
    ['#FF9A9E', '#FECFEF'], // Pink
    ['#a18cd1', '#fbc2eb'], // Purple
    ['#84fab0', '#8fd3f4'], // Cyan
    ['#e0c3fc', '#8ec5fc'], // Blue-Purple
    ['#f093fb', '#f5576c'], // Red-Pink
    ['#4facfe', '#00f2fe'], // Blue
    ['#43e97b', '#38f9d7'], // Green
    ['#fa709a', '#fee140'], // Orange
  ];
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = id.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % colors.length;
  return colors[index];
};

export default function LibraryScreen() {
  const { mode } = useThemeStore();
  const { books, addBook, removeBook, updateBookTags } = useBookStore();
  const [isImporting, setIsImporting] = useState(false);
  const [selectedTag, setSelectedTag] = useState<string>('All');

  // Sheet State
  const [optionsBook, setOptionsBook] = useState<Book | null>(null);
  const [isOptionsVisible, setIsOptionsVisible] = useState(false);

  // Derive unique tags from all books
  const allTags = useMemo(() => {
    const tags = new Set<string>();
    books.forEach(book => {
      book.tags?.forEach(tag => tags.add(tag));
    });
    // Ensure "Reading" and "Finished" are always there as defaults if books exist
    if (books.length > 0) {
      tags.add('Reading');
      tags.add('Finished');
    }
    return ['All', ...Array.from(tags).sort()];
  }, [books]);

  const filteredBooks = useMemo(() => {
    if (selectedTag === 'All') return books;
    return books.filter(book => book.tags?.includes(selectedTag));
  }, [books, selectedTag]);

  const pickDocument = async () => {
    if (isImporting) return;
    setIsImporting(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'application/epub+zip'],
        copyToCacheDirectory: true,
      });

      if (result.canceled) return;

      const file = result.assets[0];

      // Check for duplicates before copying
      if (books.some(b => b.name === file.name.replace(/\.[^/.]+$/, "") && b.size === file.size)) {
        Alert.alert('Duplicate', 'This book is already in your library.');
        return;
      }

      const timestamp = Date.now();
      const fileName = `${timestamp}-${file.name}`;
      const booksDir = `${FileSystem.documentDirectory}books/`;
      const destPath = `${booksDir}${fileName}`;

      const dirInfo = await FileSystem.getInfoAsync(booksDir);
      if (!dirInfo.exists) {
        await FileSystem.makeDirectoryAsync(booksDir, { intermediates: true });
      }

      await FileSystem.copyAsync({
        from: file.uri,
        to: destPath,
      });

      addBook({
        id: timestamp.toString(),
        uri: destPath,
        name: file.name.replace(/\.[^/.]+$/, ""),
        type: file.mimeType?.includes('epub') || file.name.endsWith('.epub') ? 'epub' : 'pdf',
        size: file.size,
        tags: ['Reading'], // Add default tag on import
      });

    } catch (err) {
      console.error('Error picking file:', err);
      Alert.alert('Error', 'An error occurred while importing the book.');
    } finally {
      setIsImporting(false);
    }
  };

  const handleBookOptions = (book: Book) => {
    setOptionsBook(book);
    setIsOptionsVisible(true);
  };

  const handleToggleFinished = () => {
    if (!optionsBook) return;
    const currentTags = optionsBook.tags || [];
    if (currentTags.includes('Finished')) {
      updateBookTags(optionsBook.id, currentTags.filter(t => t !== 'Finished').concat('Reading'));
    } else {
      updateBookTags(optionsBook.id, currentTags.filter(t => t !== 'Reading').concat('Finished'));
    }
    setIsOptionsVisible(false);
  };

  const handleDeleteBook = async () => {
    if (!optionsBook) return;
    Alert.alert(
      'Delete Book',
      `Are you sure you want to delete "${optionsBook.name}"? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const fileInfo = await FileSystem.getInfoAsync(optionsBook.uri);
              if (fileInfo.exists) {
                await FileSystem.deleteAsync(optionsBook.uri, { idempotent: true });
              }
              removeBook(optionsBook.id);
              setIsOptionsVisible(false);
            } catch (err) {
              console.error('Error deleting book:', err);
              Alert.alert('Error', 'Failed to delete the book file.');
            }
          }
        }
      ]
    );
  };

  const renderBook = ({ item }: { item: Book }) => {
    const [primaryColor, secondaryColor] = getBookColor(item.id);
    const progress = item.totalPageCount ? (item.lastReadPosition || 1) / item.totalPageCount : 0;

    return (
      <TouchableOpacity
        onPress={() => router.push(`/reader/${item.id}`)}
        onLongPress={() => handleBookOptions(item)}
        activeOpacity={0.7}
        style={{ width: ITEM_WIDTH, marginBottom: GAP * 2 }}
      >
        <View
          style={{
            height: ITEM_WIDTH * 1.5,
            backgroundColor: primaryColor,
            borderRadius: 24,
            marginBottom: 12,
            justifyContent: 'center',
            alignItems: 'center',
            overflow: 'hidden',
            position: 'relative'
          }}
          className="shadow-xl"
        >
          {/* Subtle patterns for premium feel */}
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,0.1)' }} />
          <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '40%', backgroundColor: secondaryColor, opacity: 0.6 }} />

          <Text className="text-6xl font-serif text-white opacity-90 font-black">{item.name.charAt(0).toUpperCase()}</Text>

          {/* Progress bar */}
          {progress > 0 && (
            <View className="absolute bottom-0 left-0 right-0 h-2 bg-black/20">
              <View className="h-full bg-white/90" style={{ width: `${Math.min(100, progress * 100)}%` }} />
            </View>
          )}

          {/* Type tag */}
          <View className="absolute top-3 right-3 px-2 py-1 rounded-md bg-black/20">
            <Text className="text-[10px] font-bold text-white uppercase">{item.type}</Text>
          </View>
        </View>

        <Text className={`font-bold text-base leading-tight mb-1 ${mode === 'light' ? 'text-gray-900' : 'text-gray-100'}`} numberOfLines={2}>
          {item.name}
        </Text>
        <Text className={`text-xs font-semibold ${mode === 'light' ? 'text-gray-400' : 'text-gray-500'}`}>
          {item.type === 'epub' ? 'EPUB' : 'PDF'} • {(item.size || 0) > 1024 * 1024 ? `${((item.size || 0) / (1024 * 1024)).toFixed(1)} MB` : `${((item.size || 0) / 1024).toFixed(0)} KB`}
        </Text>
      </TouchableOpacity>
    );
  };

  const isLight = mode === 'light';

  return (
    <SafeAreaView className={`flex-1 ${isLight ? 'bg-gray-50' : 'bg-[#0a0a0a]'}`} edges={['top', 'left', 'right']}>
      <View className="flex-1 px-4">
        {/* Header */}
        <View className="flex-row justify-between items-center py-6">
          <Text className={`text-4xl font-black tracking-tighter ${isLight ? 'text-gray-900' : 'text-white'}`}>
            Library
          </Text>
          <TouchableOpacity
            onPress={pickDocument}
            disabled={isImporting}
            className={`w-12 h-12 rounded-2xl justify-center items-center ${isLight ? 'bg-white shadow-sm' : 'bg-white/10'}`}
          >
            <IconSymbol name="plus" size={24} color={isLight ? '#000' : '#fff'} />
          </TouchableOpacity>
        </View>

        {/* Category Bar */}
        <View className="mb-6 -mx-4">
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}
          >
            {allTags.map(tag => {
              const isActive = selectedTag === tag;
              return (
                <Pressable
                  key={tag}
                  onPress={() => setSelectedTag(tag)}
                  style={{
                    paddingHorizontal: 20,
                    paddingVertical: 10,
                    borderRadius: 16,
                    borderWidth: 1,
                    backgroundColor: isActive
                      ? (isLight ? '#000' : '#fff')
                      : (isLight ? '#fff' : 'rgba(255,255,255,0.05)'),
                    borderColor: isActive
                      ? (isLight ? '#000' : '#fff')
                      : (isLight ? '#e5e7eb' : 'transparent'),
                    shadowColor: '#000',
                    shadowOffset: { width: 0, height: 1 },
                    shadowOpacity: isLight && !isActive ? 0.05 : 0,
                    shadowRadius: 2,
                    elevation: isLight && !isActive ? 1 : 0,
                  }}
                >
                  <Text style={{
                    fontWeight: 'bold',
                    fontSize: 14,
                    color: isActive
                      ? (isLight ? '#fff' : '#000')
                      : (isLight ? '#4b5563' : '#9ca3af')
                  }}>
                    {tag}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <FlatList
          data={filteredBooks}
          keyExtractor={(item) => item.id}
          renderItem={renderBook}
          numColumns={COLUMN_COUNT}
          columnWrapperStyle={{ gap: GAP }}
          contentContainerStyle={{ paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={() => (
            <View className="flex-1 justify-center items-center py-32">
              <IconSymbol name="book.closed" size={64} color={isLight ? '#D1D5DB' : '#333'} />
              <Text className={`text-lg mt-6 font-bold ${isLight ? 'text-gray-400' : 'text-gray-600'}`}>
                {selectedTag === 'All' ? 'Your library is empty' : `No books in "${selectedTag}"`}
              </Text>
              <Text className={`text-sm mt-2 font-medium ${isLight ? 'text-gray-300' : 'text-gray-700'}`}>
                Import a book to get started
              </Text>
            </View>
          )}
        />
      </View>

      <BookOptionsSheet
        book={optionsBook}
        isVisible={isOptionsVisible}
        onClose={() => setIsOptionsVisible(false)}
        onToggleFinished={handleToggleFinished}
        onDelete={handleDeleteBook}
        onRead={() => {
          setIsOptionsVisible(false);
          if (optionsBook) router.push(`/reader/${optionsBook.id}`);
        }}
        onManageTags={() => {
          setIsOptionsVisible(false);
          // Future feature: tag management
          Alert.alert('Coming Soon', 'Tag management will be available in a future update.');
        }}
      />
    </SafeAreaView>
  );
}
