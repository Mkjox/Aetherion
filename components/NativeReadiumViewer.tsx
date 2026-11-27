import React, { useEffect } from 'react';
import { Platform, Text, View } from 'react-native';
import { addReadiumListener, closeBook, isReadiumNativeAvailable, openBook } from '../native-modules/ReadiumBridge';

interface NativeReadiumViewerProps {
    uri: string;
    initialLocation?: string | null;
    onLocationChange?: (cfi: string, progress: number, page?: number, total?: number) => void;
    onTotalPages?: (total: number) => void;
    onNavigationTimeout?: () => void;
    onClose?: () => void;
    theme?: 'light' | 'dark' | 'oled' | 'sepia';
    fontSize?: number;
    fontFamily?: string;
}

export default function NativeReadiumViewer({
    uri,
    initialLocation,
    onLocationChange,
    onTotalPages,
    onNavigationTimeout,
    onClose,
    theme,
    fontSize,
    fontFamily,
}: NativeReadiumViewerProps) {
    useEffect(() => {
        if (!isReadiumNativeAvailable) return;

        let removeListener: (() => void) | null = null;

        try {
            openBook(uri, { theme, fontSize, fontFamily, initialLocation }).catch((e: any) => {
                console.error('openBook error:', e);
            });

            removeListener = addReadiumListener((ev) => {
                if (ev.type === 'location') {
                    onLocationChange?.(ev.cfi, ev.progress, ev.page, ev.total);
                } else if (ev.type === 'totalPages') {
                    onTotalPages?.(ev.total);
                } else if (ev.type === 'navigationTimeout') {
                    onNavigationTimeout?.();
                } else if (ev.type === 'error') {
                    console.error('Readium native error:', ev.message);
                }
            });
        } catch (e) {
            console.error('Error opening Readium native viewer (bridge):', e);
        }

        return () => {
            try {
                closeBook();
            } catch {}
            if (removeListener) removeListener();
            onClose?.();
        };
    }, [uri, theme, fontSize, fontFamily, initialLocation, onLocationChange, onTotalPages, onNavigationTimeout, onClose]);

    if (!isReadiumNativeAvailable) {
        return (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 18 }}>
                <Text style={{ color: Platform.OS === 'ios' ? '#000' : '#fff', textAlign: 'center', fontWeight: '600' }}>Readium native integration not installed.</Text>
                <Text style={{ marginTop: 8, color: Platform.OS === 'ios' ? '#444' : '#ccc', textAlign: 'center' }}>
                    Readium (R2) requires native SDK setup. Follow Readium Mobile SDK docs at https://readium.org/mobile to install and build the native bridge for React Native.
                </Text>
            </View>
        );
    }

    return <View style={{ flex: 1 }} />;
}

export const isReadiumAvailable = isReadiumNativeAvailable;
