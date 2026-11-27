import { HapticTab } from '@/components/haptic-tab';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Tabs } from 'expo-router';
import { Platform } from 'react-native';
import { useThemeStore } from '../../store/themeStore';

export default function TabLayout() {
    const mode = useThemeStore(state => state.mode);
    const isLight = mode === 'light';
    const isOLED = mode === 'oled';

    return (
        <Tabs
            screenOptions={{
                headerShown: false,
                tabBarButton: HapticTab,
                tabBarActiveTintColor: isLight ? '#3B82F6' : '#60A5FA',
                tabBarInactiveTintColor: isLight ? '#6b7280' : '#9ca3af',
                tabBarStyle: Platform.select({
                    ios: {
                        position: 'absolute',
                        backgroundColor: isLight
                            ? 'rgba(0,0,0,0.8)'
                            : isOLED
                                ? '#000000'
                                : 'rgba(255,255,255,0.8)'
                    },
                    default: {
                        backgroundColor: isLight ? '#ffffff' : isOLED ? '#000000' : '#111827',
                        borderTopColor: isLight ? '#1f2937' : '#e5e7eb',
                    },
                }),
            }}
        >
            <Tabs.Screen
                name="index"
                options={{
                    title: 'Library',
                    tabBarIcon: ({ color }) => (
                        <IconSymbol name="book" size={28} color={color} />
                    ),
                }}
            />
            <Tabs.Screen
                name="settings"
                options={{
                    title: 'Settings',
                    tabBarIcon: ({ color }) => (
                        <IconSymbol name="gear" size={28} color={color} />
                    ),
                }}
            />
            <Tabs.Screen
                name="search"
                options={{
                    title: 'Search',
                    tabBarIcon: ({ color }) => (
                        <IconSymbol name="magnifyingglass" size={28} color={color} />
                    ),
                }}
            />
        </Tabs>
    );
}
