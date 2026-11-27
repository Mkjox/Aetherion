import { BookOptionsSheet } from '@/components/BookOptionsSheet';
import { ScannedFile, ScanResultsSheet } from '@/components/ScanResultsSheet';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Book, useBookStore } from '@/store/bookStore';
import { useThemeStore } from '@/store/themeStore';
import Constants from 'expo-constants';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { router } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Alert, FlatList, PermissionsAndroid, Platform, Pressable, ScrollView, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

const GAP = 16;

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

// Directories to scan on Android
const SCAN_DIRECTORIES = [
  '/storage/emulated/0/Download',
  '/storage/emulated/0/Downloads',
  '/storage/emulated/0/Documents',
  // '/storage/emulated/0/DCIM',
  '/storage/emulated/0/Telegram',
  '/storage/emulated/0/WhatsApp',
  '/storage/emulated/0/Android/data',
  '/storage/emulated/0/Books',
  '/storage/emulated/0/',
];

async function requestStoragePermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;

  try {
    const sdkInt = Platform.Version;

    if (typeof sdkInt === 'number' && sdkInt >= 30) {
      // Android 11+ requires MANAGE_EXTERNAL_STORAGE for non-media files
      // Test if we already have All Files Access by trying to write a file to the root of external storage
      try {
        const testPath = '/storage/emulated/0/.readence_test';
        await ReactNativeBlobUtil.fs.writeFile(testPath, 'test', 'utf8');
        await ReactNativeBlobUtil.fs.unlink(testPath);
        return true; // We have permission!
      } catch (e) {
        // Permission denied, we need to prompt the user
      }

      return new Promise((resolve) => {
        Alert.alert(
          'All Files Access Required',
          'Readence needs "All Files Access" to scan for PDFs on your device. Please enable it in the next screen, then tap Scan again.',
          [
            { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
            {
              text: 'Open Settings',
              onPress: async () => {
                try {
                  const pkg = Constants.expoConfig?.android?.package || 'com.mkjox.readence';
                  await IntentLauncher.startActivityAsync(
                    'android.settings.MANAGE_APP_ALL_FILES_ACCESS_PERMISSION',
                    { data: `package:${pkg}` }
                  );
                } catch (e) {
                  try {
                    await IntentLauncher.startActivityAsync('android.settings.MANAGE_ALL_FILES_ACCESS_PERMISSION');
                  } catch (err) { }
                }
                resolve(false); // Return false so scan doesn't start while in settings
              }
            }
          ]
        );
      });
    } else {
      // Android 10 and below
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE,
        {
          title: 'Storage Permission',
          message: 'Readence needs access to your storage to scan for PDF files.',
          buttonPositive: 'Allow',
          buttonNegative: 'Deny',
        }
      );
      return granted === PermissionsAndroid.RESULTS.GRANTED;
    }
  } catch (err) {
    console.error('Permission error:', err);
    return false;
  }
}

async function scanDirectoryForPDFs(
  dirPath: string,
  results: ScannedFile[],
  visited: Set<string>,
  onProgress: (msg: string) => void,
  maxDepth: number = 5,
  currentDepth: number = 0
): Promise<void> {
  if (currentDepth > maxDepth) return;
  if (visited.has(dirPath)) return;
  visited.add(dirPath);

  try {
    const isDir = await ReactNativeBlobUtil.fs.isDir(dirPath);
    if (!isDir) return;

    const items = await ReactNativeBlobUtil.fs.ls(dirPath);

    for (const item of items) {
      // Skip hidden folders, node_modules, cache, etc.
      if (item.startsWith('.') || item === 'node_modules' || item === 'cache' || item === 'Cache') {
        continue;
      }

      const fullPath = `${dirPath}/${item}`;

      try {
        const itemIsDir = await ReactNativeBlobUtil.fs.isDir(fullPath);

        if (itemIsDir) {
          // Don't recurse into Android/data too deeply
          if (fullPath.includes('Android/data') && currentDepth > 2) continue;
          await scanDirectoryForPDFs(fullPath, results, visited, onProgress, maxDepth, currentDepth + 1);
        } else if (item.toLowerCase().endsWith('.pdf')) {
          const stat = await ReactNativeBlobUtil.fs.stat(fullPath);
          const folderParts = dirPath.split('/');
          const folderName = folderParts[folderParts.length - 1] || 'Root';

          // Show progress with folder being scanned
          onProgress(`Scanning: ${folderName}`);

          results.push({
            path: fullPath,
            name: item,
            size: parseInt(stat.size as any, 10) || 0,
            folder: folderName,
            folderPath: dirPath,
          });
        }
      } catch {
        // Skip files/dirs we can't access
      }
    }
  } catch {
    // Skip directories we can't read
  }
}

export default function LibraryScreen() {
  const { mode } = useThemeStore();
  const { books, addBook, removeBook, updateBookTags } = useBookStore();
  const [isImporting, setIsImporting] = useState(false);
  const [selectedTag, setSelectedTag] = useState<string>('All');

  // Sheet State
  const [optionsBook, setOptionsBook] = useState<Book | null>(null);
  const [isOptionsVisible, setIsOptionsVisible] = useState(false);

  // Multi-select State
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Scan State
  const [isScanVisible, setIsScanVisible] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [scannedFiles, setScannedFiles] = useState<ScannedFile[]>([]);
  const [scanProgress, setScanProgress] = useState('Preparing...');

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

  const alreadyImportedNames = useMemo(() => {
    return new Set(books.map(b => b.name));
  }, [books]);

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

  const startScan = async () => {
    const hasPermission = await requestStoragePermission();
    if (!hasPermission) {
      Alert.alert(
        'Permission Required',
        'Storage permission is needed to scan for PDFs. Please grant it in Settings.',
      );
      return;
    }

    setScannedFiles([]);
    setScanProgress('Preparing...');
    setIsScanning(true);
    setIsScanVisible(true);

    // Run scan in a non-blocking way
    setTimeout(async () => {
      const results: ScannedFile[] = [];
      const visited = new Set<string>();

      // Deduplicate scan directories (e.g. /storage/emulated/0/ contains Downloads, etc.)
      // Scan specific dirs first, then the root
      for (const dir of SCAN_DIRECTORIES) {
        try {
          const exists = await ReactNativeBlobUtil.fs.isDir(dir);
          if (exists) {
            const folderName = dir.split('/').filter(Boolean).pop() || dir;
            setScanProgress(`Scanning: ${folderName}`);
            await scanDirectoryForPDFs(dir, results, visited, (msg) => {
              setScanProgress(msg);
              // Periodically update the results to show live progress
              setScannedFiles([...results]);
            });
          }
        } catch {
          // Skip inaccessible directories
        }
      }

      // Deduplicate by file path
      const uniqueResults = Array.from(
        new Map(results.map((f) => [f.path, f])).values()
      );

      setScannedFiles(uniqueResults);
      setIsScanning(false);
      setScanProgress(`Found ${uniqueResults.length} PDFs`);
    }, 100);
  };

  const handleImportScanned = useCallback(async (files: ScannedFile[]) => {
    const booksDir = `${FileSystem.documentDirectory}books/`;

    const dirInfo = await FileSystem.getInfoAsync(booksDir);
    if (!dirInfo.exists) {
      await FileSystem.makeDirectoryAsync(booksDir, { intermediates: true });
    }

    let imported = 0;
    for (const file of files) {
      try {
        const nameWithoutExt = file.name.replace(/\.[^/.]+$/, '');
        // Double-check it's not already imported
        if (books.some(b => b.name === nameWithoutExt && b.size === file.size)) {
          continue;
        }

        const timestamp = Date.now() + imported; // Ensure unique IDs
        const destFileName = `${timestamp}-${file.name}`;
        const destPath = `${booksDir}${destFileName}`;

        // Copy from the original location to our app's books directory
        await ReactNativeBlobUtil.fs.cp(file.path, destPath.replace('file://', ''));

        addBook({
          id: timestamp.toString(),
          uri: destPath,
          name: nameWithoutExt,
          type: 'pdf',
          size: file.size,
          tags: ['Reading'],
        });

        imported++;
      } catch (err) {
        console.error(`Error importing ${file.name}:`, err);
      }
    }

    setIsScanVisible(false);

    if (imported > 0) {
      Alert.alert('Import Complete', `Successfully imported ${imported} PDF${imported !== 1 ? 's' : ''} to your library.`);
    }
  }, [books, addBook]);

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
      'Remove from Library',
      `Are you sure you want to remove "${optionsBook.name}" from your library?\n\n(The original file on your phone will not be deleted.)`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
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

  const toggleSelectMode = () => {
    if (isSelectMode) {
      setSelectedIds(new Set());
    }
    setIsSelectMode(!isSelectMode);
  };

  const toggleBookSelection = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleDeleteSelected = async () => {
    if (selectedIds.size === 0) return;
    Alert.alert(
      'Remove Selected',
      `Are you sure you want to remove ${selectedIds.size} book${selectedIds.size !== 1 ? 's' : ''} from your library?\n\n(Original files on your phone will not be deleted.)`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            for (const id of selectedIds) {
              const bookToDelete = books.find(b => b.id === id);
              if (bookToDelete) {
                try {
                  const fileInfo = await FileSystem.getInfoAsync(bookToDelete.uri);
                  if (fileInfo.exists) {
                    await FileSystem.deleteAsync(bookToDelete.uri, { idempotent: true });
                  }
                } catch (err) {
                  console.error('Error deleting book file:', err);
                }
                removeBook(id);
              }
            }
            setSelectedIds(new Set());
            setIsSelectMode(false);
          }
        }
      ]
    );
  };

  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isLandscape = width > height;
  const columnCount = isLandscape ? (width >= 900 ? 4 : 3) : 2;
  const availableWidth = Math.max(0, width - insets.left - insets.right - 32);
  const itemWidth = (availableWidth - GAP * (columnCount - 1)) / columnCount;

  const renderBook = ({ item }: { item: Book }) => {
    const [primaryColor, secondaryColor] = getBookColor(item.id);
    const progress = item.totalPageCount ? (item.lastReadPosition || 1) / item.totalPageCount : 0;
    const isSelected = selectedIds.has(item.id);

    return (
      <TouchableOpacity
        onPress={() => {
          if (isSelectMode) {
            toggleBookSelection(item.id);
          } else {
            router.push(`/reader/${item.id}`);
          }
        }}
        onLongPress={() => {
          if (!isSelectMode) handleBookOptions(item);
        }}
        activeOpacity={0.7}
        style={{ width: itemWidth, marginBottom: GAP * 1.5 }}
      >
        <View
          style={{
            height: itemWidth * 1.45,
            backgroundColor: primaryColor,
            borderRadius: 24,
            marginBottom: 12,
            justifyContent: 'center',
            alignItems: 'center',
            overflow: 'hidden',
            position: 'relative',
            borderWidth: isSelected ? 3 : 0,
            borderColor: isSelected ? '#3B82F6' : 'transparent',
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

          {/* Selection checkmark */}
          {isSelectMode && (
            <View
              style={{
                position: 'absolute',
                top: 10,
                left: 10,
                width: 28,
                height: 28,
                borderRadius: 14,
                backgroundColor: isSelected ? '#3B82F6' : 'rgba(0,0,0,0.35)',
                borderWidth: 2,
                borderColor: isSelected ? '#3B82F6' : 'rgba(255,255,255,0.6)',
                justifyContent: 'center',
                alignItems: 'center',
              }}
            >
              {isSelected && (
                <IconSymbol name="checkmark" size={16} color="#fff" />
              )}
            </View>
          )}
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
        <View className={`flex-row justify-between items-center ${isLandscape ? 'py-3' : 'py-6'}`}>
          <Text className={`text-4xl font-black tracking-tighter ${isLight ? 'text-gray-900' : 'text-white'}`}>
            {isSelectMode ? `${selectedIds.size} Selected` : 'Library'}
          </Text>
          <View className="flex-row" style={{ gap: 10 }}>
            {/* Select Mode Toggle */}
            <TouchableOpacity
              onPress={toggleSelectMode}
              className={`w-12 h-12 rounded-2xl justify-center items-center ${isSelectMode ? 'bg-blue-500' : (isLight ? 'bg-white shadow-sm' : 'bg-white/10')}`}
            >
              <IconSymbol name="checkmark.circle" size={22} color={isSelectMode ? '#fff' : (isLight ? '#6366f1' : '#a5b4fc')} />
            </TouchableOpacity>

            {/* Delete Selected Button (visible when items selected) */}
            {isSelectMode && selectedIds.size > 0 && (
              <TouchableOpacity
                onPress={handleDeleteSelected}
                className="w-12 h-12 rounded-2xl justify-center items-center bg-red-500"
              >
                <IconSymbol name="trash" size={22} color="#fff" />
              </TouchableOpacity>
            )}

            {/* Scan Button */}
            {!isSelectMode && (
              <TouchableOpacity
                onPress={startScan}
                disabled={isScanning}
                className={`w-12 h-12 rounded-2xl justify-center items-center ${isLight ? 'bg-white shadow-sm' : 'bg-white/10'}`}
                style={isScanning ? { opacity: 0.5 } : undefined}
              >
                <IconSymbol name="doc.text.magnifyingglass" size={22} color={isLight ? '#6366f1' : '#a5b4fc'} />
              </TouchableOpacity>
            )}

            {/* Add Button */}
            {!isSelectMode && (
              <TouchableOpacity
                onPress={pickDocument}
                disabled={isImporting}
                className={`w-12 h-12 rounded-2xl justify-center items-center ${isLight ? 'bg-white shadow-sm' : 'bg-white/10'}`}
              >
                <IconSymbol name="plus" size={24} color={isLight ? '#000' : '#fff'} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Category Bar */}
        <View className={`${isLandscape ? 'mb-3' : 'mb-6'} -mx-4`}>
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
          key={`grid-${columnCount}`}
          data={filteredBooks}
          keyExtractor={(item) => item.id}
          renderItem={renderBook}
          numColumns={columnCount}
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

      <ScanResultsSheet
        isVisible={isScanVisible}
        isScanning={isScanning}
        scannedFiles={scannedFiles}
        scanProgress={scanProgress}
        onClose={() => {
          setIsScanVisible(false);
          setIsScanning(false);
        }}
        onImportSelected={handleImportScanned}
        alreadyImportedNames={alreadyImportedNames}
      />
    </SafeAreaView>
  );
}
