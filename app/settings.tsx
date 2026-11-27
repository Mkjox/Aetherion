import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function SettingsScreen() {
    return (
        <SafeAreaView className="flex-1 bg-white dark:bg-black p-4">
            <Text className="text-3xl font-bold text-black dark:text-white mb-6">Settings</Text>
            <View className="space-y-4">
                <Text className="text-gray-500">Preferences will appear here.</Text>
            </View>
        </SafeAreaView>
    );
}
