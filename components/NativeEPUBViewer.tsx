import React, { useEffect } from 'react';
import { Platform, Text, View } from 'react-native';

// Try to require the native FolioReader wrapper if installed.
let FolioReader: any = null;
try {
    // some wrappers export default, some named
     
    const mod = require('react-native-folio-reader');
    FolioReader = mod && (mod.default || mod.FolioReader || mod);
} catch (e) {
    FolioReader = null;
}

export const isNativeFolioAvailable = Boolean(FolioReader);

interface NativeEPUBViewerProps {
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

export default function NativeEPUBViewer({
    uri,
    initialLocation,
    onLocationChange,
    onTotalPages,
    onNavigationTimeout,
    onClose,
    theme,
    fontSize,
    fontFamily,
}: NativeEPUBViewerProps) {
    useEffect(() => {
        if (!FolioReader) return;

        const options: any = {
            // Map our settings to FolioReader options where possible
            // These option keys differ by wrapper; user may need to adapt after install
            theme: theme === 'dark' || theme === 'oled' ? 'dark' : (theme === 'sepia' ? 'sepia' : 'default'),
            // we keep font size/font family hints for wrappers that support them
            fontSize: fontSize,
            fontFamily: fontFamily,
        };

        try {
            // Most folio wrappers provide an `open` or `present` method.
            if (typeof FolioReader.open === 'function') {
                FolioReader.open(uri, options);
            } else if (typeof FolioReader.present === 'function') {
                FolioReader.present(uri, options);
            } else if (typeof FolioReader.show === 'function') {
                FolioReader.show(uri, options);
            } else {
                console.warn('FolioReader API does not expose open/present/show.');
            }
        } catch (e) {
            console.error('Error opening native FolioReader:', e);
        }

        return () => {
            try {
                if (typeof FolioReader.close === 'function') FolioReader.close();
            } catch {}
            onClose?.();
        };
    }, [uri]);

    if (!FolioReader) {
        return (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                <Text style={{ color: Platform.OS === 'ios' ? '#000' : '#fff' }}>Native EPUB reader not installed.</Text>
                <Text style={{ marginTop: 8, color: Platform.OS === 'ios' ? '#444' : '#ccc' }}>Run `yarn add react-native-folio-reader` and follow native setup.</Text>
            </View>
        );
    }

    // The native reader is presented modally / in a native activity; nothing to render here.
    return <View style={{ flex: 1 }} />;
}
