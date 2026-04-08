import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'nativewind';
import { useEffect } from 'react';
import 'react-native-reanimated';
import '../global.css';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useThemeStore } from '../store/themeStore';

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const { mode } = useThemeStore();
  const { setColorScheme } = useColorScheme();
  const [loaded] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  // Sync theme store with NativeWind
  useEffect(() => {
    // NativeWind's color scheme expects 'light' or 'dark'
    // OLED is treated as dark for Tailwind/NativeWind purposes
    const scheme = mode === 'light' ? 'light' : 'dark';
    setColorScheme(scheme);
  }, [mode, setColorScheme]);

  // Unlock orientation programmatically
  useEffect(() => {
    // Check if the native module is available before calling to prevent crashes 
    // during development when the native build hasn't finished yet.
    if (ScreenOrientation.unlockAsync) {
      ScreenOrientation.unlockAsync().catch(() => {
        // Silently fail if native module is not linked yet
      });
    }
  }, []);

  if (!loaded) {
    return null;
  }

  // Memoize themes if needed, but standard navigation themes are simple objects
  const navigationTheme = mode === 'light' ? DefaultTheme : DarkTheme;

  return (
    <SafeAreaProvider>
        <ThemeProvider value={navigationTheme}>
        <Stack>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="reader/[id]" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
            <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Settings' }} />
            <Stack.Screen name="+not-found" />
        </Stack>
        <StatusBar style={mode === 'light' ? 'dark' : 'light'} />
        </ThemeProvider>
    </SafeAreaProvider>
  );
}
