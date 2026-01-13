import { IconSymbol } from '@/components/ui/icon-symbol';
import { Book, useBookStore } from '@/store/bookStore';
import { useThemeStore } from '@/store/themeStore';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useRouter } from 'expo-router';
import React from 'react';
import { Dimensions, FlatList, Text, TouchableOpacity, View } from 'react-native';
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
  // Simple hash
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = id.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % colors.length;
  return colors[index];
};

export default function LibraryScreen() {
  const router = useRouter();
  const { mode } = useThemeStore();
  const { books, addBook } = useBookStore();

  const pickDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'application/epub+zip'],
        copyToCacheDirectory: true,
      });

      if (result.canceled) return;

      const file = result.assets[0];
      const timestamp = Date.now();
      const fileName = `${timestamp}-${file.name}`;
      const destPath = `${FileSystem.documentDirectory}books/${fileName}`;
      const booksDir = `${FileSystem.documentDirectory}books/`;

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
        name: file.name.replace(/\.[^/.]+$/, ""), // Remove extension for display name
        type: file.mimeType?.includes('epub') || file.name.endsWith('.epub') ? 'epub' : 'pdf',
        size: file.size,
      });

    } catch (err) {
      console.error('Error picking file:', err);
      // Alert the user about the error, often due to activity loss on Android
      if (err instanceof Error && err.message.includes('activity is no longer available')) {
        alert('Failed to pick file. Please try again.');
      } else {
        alert('An error occurred while importing the book.');
      }
    }
  };

  const renderBook = ({ item }: { item: Book }) => {
    const [primaryColor, secondaryColor] = getBookColor(item.id);

    return (
      <TouchableOpacity
        onPress={() => router.push(`/reader/${item.id}`)}
        className="mb-4 shadow-sm"
        style={{ width: ITEM_WIDTH }}
      >
        <View
          style={{
            height: ITEM_WIDTH * 1.5,
            backgroundColor: primaryColor,
            borderRadius: 12,
            marginBottom: 8,
            justifyContent: 'center',
            alignItems: 'center',
            overflow: 'hidden',
            position: 'relative'
          }}
          className="shadow-md"
        >
          {/* Decorative Gradient Overlay (Simulated) */}
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,0.1)' }} />
          <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '40%', backgroundColor: secondaryColor, opacity: 0.6 }} />

          {/* Placeholder Cover Content */}
          <Text className="text-6xl font-serif text-white opacity-80 font-bold">
            {item.name.charAt(0).toUpperCase()}
          </Text>

          {/* Type Badge */}
          <View className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-black/20">
            <Text className="text-[10px] text-white font-bold tracking-wider">
              {item.type.toUpperCase()}
            </Text>
          </View>
        </View>

        <View>
          <Text className={`font-semibold text-base leading-5 mb-0.5 ${mode === 'light' ? 'text-gray-900' : 'text-gray-100'}`} numberOfLines={2}>
            {item.name}
          </Text>
          <Text className={`text-xs ${mode === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
            {item.type === 'pdf' ? 'PDF Document' : 'EPUB Book'}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView className={`flex-1 ${mode === 'light' ? 'bg-gray-50' : 'bg-[#121212]'}`} edges={['top', 'left', 'right']}>
      <View className="flex-1 px-4">
        <View className="flex-row justify-between items-center py-4 mb-2">
          <Text className={`text-3xl font-bold tracking-tight ${mode === 'light' ? 'text-gray-900' : 'text-white'}`}>
            Library
          </Text>
        </View>

        {books.length === 0 ? (
          <View className="flex-1 justify-center items-center pb-20">
            <View className={`w-24 h-24 mb-6 rounded-3xl justify-center items-center ${mode === 'light' ? 'bg-blue-100' : 'bg-blue-900/30'}`}>
              <IconSymbol name="book" size={48} color={mode === 'light' ? '#3B82F6' : '#60A5FA'} />
            </View>
            <Text className={`text-xl font-bold mb-2 ${mode === 'light' ? 'text-gray-900' : 'text-white'}`}>
              Your library is empty
            </Text>
            <Text className={`text-center px-10 mb-8 ${mode === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
              Tap the + button to import PDF or EPUB files from your device.
            </Text>
          </View>
        ) : (
          <FlatList
            data={books}
            keyExtractor={(item) => item.id}
            renderItem={renderBook}
            numColumns={COLUMN_COUNT}
            columnWrapperStyle={{ gap: GAP }}
            contentContainerStyle={{ paddingBottom: 100 }}
            showsVerticalScrollIndicator={false}
          />
        )}

        {/* Floating Action Button */}
        <View className="absolute bottom-6 right-6">
          <TouchableOpacity
            onPress={pickDocument}
            className="w-16 h-16 rounded-full justify-center items-center shadow-lg bg-blue-600 active:bg-blue-700 active:scale-95 transform duration-150"
            style={{ elevation: 6, shadowColor: '#2563EB', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8 }}
          >
            <IconSymbol name="plus" size={32} color="white" />
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}
