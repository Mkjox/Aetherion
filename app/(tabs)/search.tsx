import { IconSymbol } from '@/components/ui/icon-symbol';
import { Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useThemeStore } from '../../store/themeStore';

export default function SearchScreen() {
    const { mode } = useThemeStore();

    return (
        <SafeAreaView className={`flex-1 ${mode === 'light' ? 'bg-white' : 'bg-black'} p-4`}>
            <Text className={`text-3xl font-bold ${mode === 'light' ? 'text-black' : 'text-white'} mb-4`}>Search</Text>
            <View className={`flex-row items-center ${mode === 'light' ? 'bg-gray-100' : 'bg-gray-900'} rounded-xl p-3`}>
                <IconSymbol name="magnifyingglass" size={20} color="#9CA3AF" />
                <TextInput
                    placeholder="Search items..."
                    placeholderTextColor="#9CA3AF"
                    className={`flex-1 ml-2 ${mode === 'light' ? 'text-black' : 'text-white'} text-base`}
                />
            </View>
        </SafeAreaView>
    );
}
