import { IconSymbol } from '@/components/ui/icon-symbol';
import { Bookmark, ReadingBackupBook, useBookStore } from '@/store/bookStore';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Alert, Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemeMode, useThemeStore } from '../../store/themeStore';

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function isBookmark(value: unknown): value is Bookmark {
    if (!isRecord(value)) return false;
    return (
        typeof value.id === 'string' &&
        typeof value.label === 'string' &&
        typeof value.position === 'number' &&
        Number.isFinite(value.position) &&
        (value.cfi === undefined || typeof value.cfi === 'string') &&
        typeof value.percentage === 'number' &&
        Number.isFinite(value.percentage) &&
        typeof value.createdAt === 'number' &&
        Number.isFinite(value.createdAt)
    );
}

export default function SettingsScreen() {
    const {
        mode,
        imagePageNavigation,
        showPageThumbnail,
        setMode,
        setImagePageNavigation,
        setShowPageThumbnail,
    } = useThemeStore();
    const { books, mergeReadingBackup } = useBookStore();
    const isOLED = mode === 'oled';

    const themes: { label: string; value: ThemeMode }[] = [
        { label: 'Light', value: 'light' },
        { label: 'Dark', value: 'dark' },
        { label: 'OLED', value: 'oled' },
    ];

    const isLight = mode === 'light';

    const exportBackup = async () => {
        try {
            const backup = {
                version: 1,
                exportedAt: new Date().toISOString(),
                books: books.map(book => ({
                    id: book.id,
                    name: book.name,
                    author: book.author,
                    type: book.type,
                    size: book.size,
                    tags: book.tags,
                    lastReadPosition: book.lastReadPosition,
                    lastReadCfi: book.lastReadCfi,
                    lastReadAt: book.lastReadAt,
                    totalPageCount: book.totalPageCount,
                    bookmarks: book.bookmarks,
                })),
            };
            const json = JSON.stringify(backup, null, 2);
            const fileName = `reader-backup-${Date.now()}`;

            if (Platform.OS === 'android') {
                if (typeof Platform.Version === 'number' && Platform.Version < 30) {
                    if (!FileSystem.cacheDirectory) throw new Error('App cache directory is unavailable.');
                    const path = `${FileSystem.cacheDirectory}${fileName}.json`;
                    await FileSystem.writeAsStringAsync(path, json, {
                        encoding: FileSystem.EncodingType.UTF8,
                    });
                    if (await Sharing.isAvailableAsync()) {
                        await Sharing.shareAsync(path, {
                            mimeType: 'application/json',
                            dialogTitle: 'Save reading backup',
                        });
                    } else {
                        Alert.alert('Backup created', `Saved to ${path}`);
                    }
                    return;
                }

                const permission = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
                if (!permission.granted) return;

                const fileUri = await FileSystem.StorageAccessFramework.createFileAsync(
                    permission.directoryUri,
                    fileName,
                    'application/json'
                );
                await FileSystem.writeAsStringAsync(fileUri, json, {
                    encoding: FileSystem.EncodingType.UTF8,
                });
                Alert.alert('Backup exported', `Saved ${fileName}.json to the selected folder.`);
            } else {
                if (!FileSystem.documentDirectory) throw new Error('App documents directory is unavailable.');
                const path = `${FileSystem.documentDirectory}${fileName}.json`;
                await FileSystem.writeAsStringAsync(path, json, {
                    encoding: FileSystem.EncodingType.UTF8,
                });
                if (await Sharing.isAvailableAsync()) {
                    await Sharing.shareAsync(path, {
                        mimeType: 'application/json',
                        dialogTitle: 'Save reading backup',
                        UTI: 'public.json',
                    });
                } else {
                    Alert.alert('Backup created', `Saved to ${path}`);
                }
            }
        } catch (error) {
            console.error('Backup export failed:', error);
            Alert.alert('Export failed', error instanceof Error ? error.message : 'Could not create the backup file.');
        }
    };

    const importBackup = async () => {
        try {
            const result = await DocumentPicker.getDocumentAsync({
                type: ['application/json', 'text/json'],
                copyToCacheDirectory: true,
            });
            if (result.canceled) return;

            const content = await FileSystem.readAsStringAsync(result.assets[0].uri, {
                encoding: FileSystem.EncodingType.UTF8,
            });
            const backup: unknown = JSON.parse(content);
            if (
                !isRecord(backup) ||
                backup.version !== 1 ||
                !Array.isArray(backup.books)
            ) {
                throw new Error('This file is not a supported Reader backup.');
            }

            const entries: ReadingBackupBook[] = backup.books.map((entry: unknown, index: number) => {
                if (!isRecord(entry) ||
                    typeof entry.id !== 'string' ||
                    typeof entry.name !== 'string' ||
                    (entry.type !== 'pdf' && entry.type !== 'epub')) {
                    throw new Error(`Backup book entry ${index + 1} is invalid.`);
                }

                const optionalNumber = (key: string) => {
                    const value = entry[key];
                    if (value === undefined) return undefined;
                    if (typeof value !== 'number' || !Number.isFinite(value)) {
                        throw new Error(`Backup book entry ${index + 1} has an invalid ${key}.`);
                    }
                    return value;
                };
                const optionalString = (key: string) => {
                    if (!(key in entry)) return undefined;
                    const value = entry[key];
                    if (typeof value !== 'string') {
                        throw new Error(`Backup book entry ${index + 1} has an invalid ${key}.`);
                    }
                    return value;
                };

                const tags = entry.tags;
                if (tags !== undefined && (!Array.isArray(tags) || !tags.every((tag): tag is string => typeof tag === 'string'))) {
                    throw new Error(`Backup book entry ${index + 1} has invalid tags.`);
                }
                const bookmarks = entry.bookmarks;
                if (bookmarks !== undefined && (!Array.isArray(bookmarks) || !bookmarks.every(isBookmark))) {
                    throw new Error(`Backup book entry ${index + 1} has invalid bookmarks.`);
                }

                return {
                    id: entry.id,
                    name: entry.name,
                    type: entry.type,
                    size: optionalNumber('size'),
                    author: optionalString('author'),
                    tags,
                    lastReadPosition: optionalNumber('lastReadPosition'),
                    lastReadCfi: optionalString('lastReadCfi'),
                    lastReadAt: optionalNumber('lastReadAt'),
                    totalPageCount: optionalNumber('totalPageCount'),
                    bookmarks,
                };
            });

            const { updated, unmatched } = mergeReadingBackup(entries);
            const details = unmatched.length
                ? `\n\n${unmatched.length} book${unmatched.length === 1 ? '' : 's'} in the backup were not found in this library. Import those books first, then import the backup again.`
                : '';
            Alert.alert('Backup imported', `Restored reading data for ${updated} book${updated === 1 ? '' : 's'}.${details}`);
        } catch (error) {
            console.error('Backup import failed:', error);
            Alert.alert('Import failed', error instanceof Error ? error.message : 'Could not import this backup.');
        }
    };

    return (
        <SafeAreaView className={`flex-1 px-4 ${isLight ? 'bg-gray-50' : isOLED ? 'bg-black' : 'bg-black'}`}>
            <ScrollView showsVerticalScrollIndicator={false}>
                <Text className={`text-4xl font-bold mt-8 mb-8 ${isLight ? 'text-gray-900' : 'text-white'}`}>
                    Settings
                </Text>

                <View className="mb-8">
                    <Text className="text-sm font-semibold uppercase tracking-wider mb-4 text-gray-500">
                        Appearance
                    </Text>

                    <View className={`flex-row p-1 rounded-xl ${isLight ? 'bg-gray-200' : isOLED ? 'bg-gray-950' : 'bg-gray-900'}`}>
                        {themes.map(t => (
                            <TouchableOpacity
                                key={t.value}
                                onPress={() => setMode(t.value)}
                                className={`flex-1 py-3 rounded-lg items-center ${mode === t.value
                                        ? isLight
                                            ? 'bg-white'
                                            : isOLED
                                                ? 'bg-gray-900'
                                                : 'bg-gray-800'
                                        : ''
                                    }`}
                            >
                                <Text
                                    className={`font-semibold ${mode === t.value
                                            ? isLight
                                                ? 'text-black'
                                                : 'text-white'
                                            : 'text-gray-500'
                                        }`}
                                >
                                    {t.label}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </View>

                <View className="mb-8">
                    <Text className="text-sm font-semibold uppercase tracking-wider mb-4 text-gray-500">
                        Reading Navigation
                    </Text>
                    <TouchableOpacity
                        onPress={() => setImagePageNavigation(!imagePageNavigation)}
                        className={`p-4 rounded-2xl flex-row items-center justify-between ${isLight ? 'bg-white' : isOLED ? 'bg-gray-950' : 'bg-gray-900'}`}
                    >
                        <View className="flex-1 pr-4">
                            <Text className={`text-base font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>
                                Page Slider Navigation
                            </Text>
                            <Text className="text-[11px] text-gray-500 mt-1">
                                Show a draggable page slider in the reader
                            </Text>
                        </View>
                        <View className={`w-12 h-7 rounded-full p-1 ${imagePageNavigation ? 'bg-indigo-500' : 'bg-gray-600'}`}>
                            <View className={`w-5 h-5 rounded-full bg-white ${imagePageNavigation ? 'ml-auto' : ''}`} />
                        </View>
                    </TouchableOpacity>
                    <TouchableOpacity
                        onPress={() => setShowPageThumbnail(!showPageThumbnail)}
                        className={`mt-3 p-4 rounded-2xl flex-row items-center justify-between ${isLight ? 'bg-white' : isOLED ? 'bg-gray-950' : 'bg-gray-900'}`}
                    >
                        <View className="flex-1 pr-4">
                            <Text className={`text-base font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>
                                Page Thumbnail Preview
                            </Text>
                            <Text className="text-[11px] text-gray-500 mt-1">
                                Preview the page image while dragging the slider
                            </Text>
                        </View>
                        <View className={`w-12 h-7 rounded-full p-1 ${showPageThumbnail ? 'bg-indigo-500' : 'bg-gray-600'}`}>
                            <View className={`w-5 h-5 rounded-full bg-white ${showPageThumbnail ? 'ml-auto' : ''}`} />
                        </View>
                    </TouchableOpacity>
                </View>

                <View className="mb-8">
                    <Text className="text-sm font-semibold uppercase tracking-wider mb-4 text-gray-500">Backup</Text>
                    <TouchableOpacity
                        onPress={exportBackup}
                        className={`p-4 rounded-2xl flex-row items-center ${isLight ? 'bg-white' : isOLED ? 'bg-gray-950' : 'bg-gray-900'}`}
                    >
                        <View className={`p-2.5 rounded-xl mr-3 ${isLight ? 'bg-gray-100' : 'bg-gray-800'}`}>
                            <IconSymbol name="square.and.arrow.up" size={20} color={isLight ? '#4B5563' : '#9CA3AF'} />
                        </View>
                        <View>
                            <Text className={`text-base font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>Export Reading Backup</Text>
                            <Text className="text-[11px] text-gray-500">Progress, bookmarks, and tags</Text>
                        </View>
                    </TouchableOpacity>
                    <TouchableOpacity
                        onPress={importBackup}
                        className={`mt-3 p-4 rounded-2xl flex-row items-center ${isLight ? 'bg-white' : isOLED ? 'bg-gray-950' : 'bg-gray-900'}`}
                    >
                        <View className={`p-2.5 rounded-xl mr-3 ${isLight ? 'bg-gray-100' : 'bg-gray-800'}`}>
                            <IconSymbol name="square.and.arrow.down" size={20} color={isLight ? '#4B5563' : '#9CA3AF'} />
                        </View>
                        <View>
                            <Text className={`text-base font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>Import Reading Backup</Text>
                            <Text className="text-[11px] text-gray-500">Restore progress, bookmarks, and tags</Text>
                        </View>
                    </TouchableOpacity>
                </View>

                <View className="mb-8">
                    <Text className="text-sm font-semibold uppercase tracking-wider mb-4 text-gray-500">
                        About
                    </Text>

                    <View className={`p-4 rounded-xl items-center ${isLight ? 'bg-white' : isOLED ? 'bg-gray-950' : 'bg-gray-900'}`}>
                        <IconSymbol name="book" size={32} color={isLight ? '#000' : '#fff'} />
                        <Text className={`text-lg font-bold mt-2 ${isLight ? 'text-gray-900' : 'text-white'}`}>
                            Reader App
                        </Text>
                        <Text className="text-gray-500 text-sm">Version 1.0.0</Text>
                    </View>
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}
