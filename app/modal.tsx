import { IconSymbol } from '@/components/ui/icon-symbol';
import { StatusBar } from 'expo-status-bar';
import { Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { FontFamily, ThemeMode, useThemeStore } from '../store/themeStore';

export default function ModalScreen() {
  const { mode, fontSize, fontFamily, setMode, setFontSize, setFontFamily } = useThemeStore();
  const isLight = mode === 'light';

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

  return (
    <View className={`flex-1 ${isLight ? 'bg-gray-50' : 'bg-gray-900'}`}>
      <StatusBar style={Platform.OS === 'ios' ? 'light' : 'auto'} />
      <ScrollView className="flex-1 px-4" showsVerticalScrollIndicator={false}>

        {/* Theme Section */}
        <View className="mt-8 mb-8">
          <Text className="text-sm font-semibold uppercase tracking-wider mb-4 text-gray-500">Appearance</Text>
          <View className={`flex-row p-1 rounded-xl ${isLight ? 'bg-gray-200' : 'bg-black/50'}`}>
            {themes.map((theme) => (
              <TouchableOpacity
                key={theme.value}
                onPress={() => setMode(theme.value)}
                className={`flex-1 py-3 px-4 rounded-lg items-center justify-center ${mode === theme.value ? (isLight ? 'bg-white shadow-sm' : 'bg-gray-800 shadow-sm') : ''}`}
              >
                <Text className={`font-semibold ${mode === theme.value ? (isLight ? 'text-black' : 'text-white') : 'text-gray-500'}`}>
                  {theme.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Typography Section */}
        <View className="mb-8">
          <Text className="text-sm font-semibold uppercase tracking-wider mb-4 text-gray-500">Typography</Text>

          {/* Font Family */}
          <View className="mb-6">
            <Text className={`text-base font-medium mb-3 ${isLight ? 'text-gray-900' : 'text-white'}`}>Font Family</Text>
            <View className="flex-row flex-wrap gap-2">
              {fonts.map((font) => (
                <TouchableOpacity
                  key={font.value}
                  onPress={() => setFontFamily(font.value)}
                  className={`px-4 py-2 rounded-full border ${fontFamily === font.value ? (isLight ? 'bg-black border-black' : 'bg-white border-white') : (isLight ? 'bg-transparent border-gray-300' : 'bg-transparent border-gray-700')}`}
                >
                  <Text className={`font-medium ${fontFamily === font.value ? (isLight ? 'text-white' : 'text-black') : (isLight ? 'text-gray-600' : 'text-gray-400')}`}>
                    {font.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Font Size */}
          <View>
            <View className="flex-row justify-between items-center mb-3">
              <Text className={`text-base font-medium ${isLight ? 'text-gray-900' : 'text-white'}`}>Font Size</Text>
              <Text className={`text-sm ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>{fontSize}px</Text>
            </View>

            <View className={`flex-row items-center p-4 rounded-xl ${isLight ? 'bg-white' : 'bg-black/50'}`}>
              <TouchableOpacity
                onPress={() => setFontSize(Math.max(12, fontSize - 2))}
                className={`p-2 rounded-full ${isLight ? 'bg-gray-100' : 'bg-gray-800'}`}
              >
                <IconSymbol name="minus" size={20} color={isLight ? '#000' : '#fff'} />
              </TouchableOpacity>

              <View className="flex-1 items-center">
                <Text style={{ fontSize: fontSize, fontFamily: fontFamily === 'monospace' ? 'monospace' : fontFamily === 'serif' ? 'serif' : 'System' }} className={`${isLight ? 'text-black' : 'text-white'} text-center`}>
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
      </ScrollView>
    </View>
  );
}
