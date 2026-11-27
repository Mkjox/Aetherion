import { IconSymbol } from '@/components/ui/icon-symbol';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FontFamily, ThemeMode, useThemeStore } from '../../store/themeStore';

export default function SettingsScreen() {
    const { mode, fontSize, fontFamily, setMode, setFontSize, setFontFamily } = useThemeStore();
    const isOLED = mode === 'oled';

    const themes: { label: string; value: ThemeMode }[] = [
        { label: 'Light', value: 'light' },
        { label: 'Dark', value: 'dark' },
        { label: 'OLED', value: 'oled' },
    ];

    const fonts: { label: string; value: FontFamily }[] = [
        { label: 'System', value: 'system' },
        { label: 'Serif', value: 'serif' },
        { label: 'Mono', value: 'monospace' },
    ];

    const isLight = mode === 'light';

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
                    <Text className="text-sm font-semibold uppercase tracking-wider mb-1 text-gray-500">
                        Typography
                    </Text>
                    <Text className="text-xs mb-4 text-gray-500">
                        Applies to EPUB books (PDFs use fixed page layouts)
                    </Text>

                    <View className="mb-6">
                        <Text className={`text-base font-medium mb-3 ${isLight ? 'text-gray-900' : 'text-white'}`}>
                            Font Family
                        </Text>

                        <View className="flex-row flex-wrap gap-2">
                            {fonts.map(f => (
                                <TouchableOpacity
                                    key={f.value}
                                    onPress={() => setFontFamily(f.value)}
                                    className={`px-4 py-2 rounded-full border ${fontFamily === f.value
                                            ? isLight
                                                ? 'bg-black border-black'
                                                : 'bg-white border-white'
                                            : isLight
                                                ? 'border-gray-300'
                                                : 'border-gray-700'
                                        }`}
                                >
                                    <Text
                                        style={{
                                            fontFamily:
                                                f.value === 'monospace'
                                                    ? 'monospace'
                                                    : f.value === 'serif'
                                                        ? 'serif'
                                                        : undefined,
                                        }}
                                        className={`font-medium ${fontFamily === f.value
                                                ? isLight
                                                    ? 'text-white'
                                                    : 'text-black'
                                                : isLight
                                                    ? 'text-gray-600'
                                                    : 'text-gray-400'
                                            }`}
                                    >
                                        {f.label}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </View>

                    <View>
                        <View className="flex-row justify-between items-center mb-3">
                            <Text className={`text-base font-medium ${isLight ? 'text-gray-900' : 'text-white'}`}>
                                Font Size
                            </Text>
                            <Text className={isLight ? 'text-gray-500' : 'text-gray-400'}>
                                {fontSize}px
                            </Text>
                        </View>

                        <View className={`flex-row items-center p-4 rounded-xl ${isLight ? 'bg-white' : isOLED ? 'bg-gray-950' : 'bg-gray-900'}`}>
                            <TouchableOpacity
                                onPress={() => setFontSize(Math.max(12, fontSize - 2))}
                                className={`p-2 rounded-full ${isLight ? 'bg-gray-100' : 'bg-gray-800'}`}
                            >
                                <IconSymbol name="minus" size={20} color={isLight ? '#000' : '#fff'} />
                            </TouchableOpacity>

                            <View className="flex-1 items-center">
                                <Text
                                    style={{
                                        fontSize,
                                        fontFamily:
                                            fontFamily === 'monospace'
                                                ? 'monospace'
                                                : fontFamily === 'serif'
                                                    ? 'serif'
                                                    : undefined,
                                    }}
                                    className={isLight ? 'text-black' : 'text-white'}
                                >
                                    Preview Text
                                </Text>
                            </View>

                            <TouchableOpacity
                                onPress={() => setFontSize(Math.min(32, fontSize + 2))}
                                className={`p-2 rounded-full ${isLight ? 'bg-gray-100' : 'bg-gray-800'}`}
                            >
                                <IconSymbol name="plus" size={20} color={isLight ? '#000' : '#fff'} />
                            </TouchableOpacity>
                        </View>
                    </View>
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
