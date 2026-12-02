import { IconSymbol } from '@/components/ui/icon-symbol';
import { StatusBar } from 'expo-status-bar';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { FontFamily, ThemeMode, useThemeStore } from '../store/themeStore';

export default function ModalScreen() {
  const {
    mode, fontSize, fontFamily, lineHeight, pageMargin, textAlign, keepAwake, pdfNightMode, overlayMode,
    setMode, setFontSize, setFontFamily, setLineHeight, setPageMargin, setTextAlign, setKeepAwake,
    setPdfNightMode, setOverlayMode,
  } = useThemeStore();
  const isLight = mode === 'light';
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

  return (
    <View className={`flex-1 ${isLight ? 'bg-gray-50' : isOLED ? 'bg-black' : 'bg-[#0a0a0a]'}`}>
      <StatusBar style={isLight ? 'dark' : 'light'} />
      <ScrollView className="flex-1 px-4" showsVerticalScrollIndicator={false}>

        {/* Theme Section */}
        <View className="mt-8 mb-8">
          <Text className="text-sm font-semibold uppercase tracking-wider mb-4 text-gray-500">Appearance</Text>
          <View className={`flex-row p-1 rounded-xl ${isLight ? 'bg-gray-200' : isOLED ? 'bg-gray-950' : 'bg-gray-900'}`}>
            {themes.map((theme) => (
              <TouchableOpacity
                key={theme.value}
                onPress={() => setMode(theme.value)}
                className={`flex-1 py-3 px-4 rounded-lg items-center justify-center ${mode === theme.value ? (isLight ? 'bg-white' : isOLED ? 'bg-gray-900' : 'bg-gray-800') : ''}`}
              >
                <Text className={`font-semibold ${mode === theme.value ? (isLight ? 'text-black' : 'text-white') : 'text-gray-500'}`}>
                  {theme.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Line Height */}
          <View className="mt-6">
            <View className="flex-row justify-between mb-3">
              <Text className={`text-base font-medium ${isLight ? 'text-gray-900' : 'text-white'}`}>Line Height</Text>
              <Text className="text-sm text-gray-500">{lineHeight.toFixed(1)}</Text>
            </View>
            <View className={`flex-row rounded-xl p-1 ${isLight ? 'bg-gray-200' : 'bg-gray-900'}`}>
              {[1.2, 1.5, 1.8, 2.0].map(value => (
                <TouchableOpacity
                  key={value}
                  onPress={() => setLineHeight(value)}
                  className={`flex-1 py-2 rounded-lg ${lineHeight === value ? (isLight ? 'bg-white' : 'bg-gray-800') : ''}`}
                >
                  <Text className={`text-center font-semibold ${lineHeight === value ? (isLight ? 'text-black' : 'text-white') : 'text-gray-500'}`}>{value.toFixed(1)}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Page Margin */}
          <View className="mt-6">
            <View className="flex-row justify-between mb-3">
              <Text className={`text-base font-medium ${isLight ? 'text-gray-900' : 'text-white'}`}>Side Margin</Text>
              <Text className="text-sm text-gray-500">{pageMargin}px</Text>
            </View>
            <View className={`flex-row rounded-xl p-1 ${isLight ? 'bg-gray-200' : 'bg-gray-900'}`}>
              {[8, 20, 32, 48].map(value => (
                <TouchableOpacity
                  key={value}
                  onPress={() => setPageMargin(value)}
                  className={`flex-1 py-2 rounded-lg ${pageMargin === value ? (isLight ? 'bg-white' : 'bg-gray-800') : ''}`}
                >
                  <Text className={`text-center font-semibold ${pageMargin === value ? (isLight ? 'text-black' : 'text-white') : 'text-gray-500'}`}>{value}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Text Alignment */}
          <View className="mt-6">
            <Text className={`text-base font-medium mb-3 ${isLight ? 'text-gray-900' : 'text-white'}`}>Text Alignment</Text>
            <View className={`flex-row rounded-xl p-1 ${isLight ? 'bg-gray-200' : 'bg-gray-900'}`}>
              {(['left', 'justify'] as const).map(value => (
                <TouchableOpacity
                  key={value}
                  onPress={() => setTextAlign(value)}
                  className={`flex-1 py-2 rounded-lg ${textAlign === value ? (isLight ? 'bg-white' : 'bg-gray-800') : ''}`}
                >
                  <Text className={`text-center font-semibold capitalize ${textAlign === value ? (isLight ? 'text-black' : 'text-white') : 'text-gray-500'}`}>{value}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>

        {/* PDF Settings Section */}
        <View className="mb-8">
            <Text className="text-sm font-semibold uppercase tracking-wider mb-4 text-gray-500">PDF Reader</Text>
            <TouchableOpacity 
                activeOpacity={0.7}
                onPress={() => setPdfNightMode(!pdfNightMode)}
                className={`flex-row items-center justify-between p-4 rounded-2xl ${isLight ? 'bg-white' : isOLED ? 'bg-gray-950' : 'bg-gray-900'}`}
            >
                <View className="flex-row items-center">
                    <View className={`p-2.5 rounded-xl mr-3 ${pdfNightMode ? 'bg-indigo-600' : (isLight ? 'bg-gray-100' : 'bg-gray-800')}`}>
                        <IconSymbol name="moon.fill" size={20} color={pdfNightMode ? '#fff' : (isLight ? '#4B5563' : '#9CA3AF')} />
                    </View>
                    <View>
                        <Text className={`text-base font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>Night Mode (Invert)</Text>
                        <Text className="text-[11px] font-medium text-gray-500">Easier on eyes in dark rooms</Text>
                    </View>
                </View>
                <View className={`w-12 h-6.5 rounded-full px-1 justify-center ${pdfNightMode ? 'bg-indigo-600 items-end' : 'bg-gray-300 items-start'}`}>
                    <View className="w-4.5 h-4.5 rounded-full bg-white" />
                </View>
            </TouchableOpacity>
        </View>

        {/* Reading Overlay Section */}
        <View className="mb-8">
            <Text className="text-sm font-semibold uppercase tracking-wider mb-4 text-gray-500">Eye Comfort</Text>
            <View className={`p-1 rounded-xl flex-row ${isLight ? 'bg-gray-200' : isOLED ? 'bg-gray-950' : 'bg-gray-900'}`}>
                {(['none', 'sepia', 'dim'] as const).map((modeOption) => (
                    <TouchableOpacity
                        key={modeOption}
                        onPress={() => setOverlayMode(modeOption)}
                        className={`flex-1 py-3 px-2 rounded-lg items-center justify-center ${overlayMode === modeOption ? (isLight ? 'bg-white' : isOLED ? 'bg-gray-900' : 'bg-gray-800') : ''}`}
                    >
                        <Text className={`font-bold text-xs uppercase ${overlayMode === modeOption ? (isLight ? 'text-black' : 'text-white') : 'text-gray-500'}`}>
                            {modeOption === 'none' ? 'Normal' : modeOption}
                        </Text>
                    </TouchableOpacity>
                ))}
            </View>
        </View>

        {/* Reading Behavior */}
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => setKeepAwake(!keepAwake)}
          className={`mb-8 flex-row items-center justify-between p-4 rounded-2xl ${isLight ? 'bg-white' : isOLED ? 'bg-gray-950' : 'bg-gray-900'}`}
        >
          <View>
            <Text className={`text-base font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>Keep Screen Awake</Text>
            <Text className="text-[11px] font-medium text-gray-500">While the reader is open</Text>
          </View>
          <View className={`w-12 h-6.5 rounded-full px-1 justify-center ${keepAwake ? 'bg-indigo-600 items-end' : 'bg-gray-300 items-start'}`}>
            <View className="w-4.5 h-4.5 rounded-full bg-white" />
          </View>
        </TouchableOpacity>

        {/* Typography Section (existing) */}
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

            <View className={`flex-row items-center p-4 rounded-xl ${isLight ? 'bg-white' : isOLED ? 'bg-gray-950' : 'bg-gray-900'}`}>
              <TouchableOpacity
                onPress={() => setFontSize(Math.max(12, fontSize - 2))}
                className={`p-2 rounded-full ${isLight ? 'bg-gray-100' : 'bg-gray-800'}`}
              >
                <IconSymbol name="minus" size={20} color={isLight ? '#000' : '#fff'} />
              </TouchableOpacity>

              <View className="flex-1 items-center">
                <Text style={{ fontSize: fontSize, fontFamily: fontFamily === 'monospace' ? 'monospace' : fontFamily === 'serif' ? 'serif' : undefined }} className={`${isLight ? 'text-black' : 'text-white'} text-center`}>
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
