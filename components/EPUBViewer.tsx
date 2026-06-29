import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

interface EPUBViewerProps {
    uri: string;
    initialLocation?: string;
    onLocationChange?: (cfi: string, progress: number) => void;
    onTotalPages?: (total: number) => void;
    fontSize?: number;
    fontFamily?: string;
    theme?: 'light' | 'dark' | 'sepia';
}

export const EPUBViewer = ({ 
    uri, 
    initialLocation, 
    onLocationChange, 
    onTotalPages,
    fontSize = 16,
    fontFamily = 'system',
    theme = 'light'
}: EPUBViewerProps) => {
    const webViewRef = useRef<WebView>(null);
    const [isLoading, setIsLoading] = useState(true);

    const bridgeHtml = `
    <!DOCTYPE html>
    <html>
    <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
        <script src="https://cdnjs.cloudflare.com/ajax/libs/epub.js/0.3.88/epub.min.js"></script>
        <style>
            body { margin: 0; padding: 0; background: transparent; overflow: hidden; height: 100vh; font-family: sans-serif; }
            #viewer { height: 100vh; width: 100vw; }
        </style>
    </head>
    <body>
        <div id="viewer"></div>
        <script>
            var book;
            var rendition;
            var currentCfi;

            function init(epubPath, location) {
                book = ePub(epubPath);
                rendition = book.renderTo("viewer", {
                    width: "100%",
                    height: "100%",
                    flow: "paginated",
                    manager: "default"
                });

                rendition.display(location).then(() => {
                    window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'onLoad' }));
                    updateTheme("${theme}");
                    updateFontSize(${fontSize});
                    updateFontFamily("${fontFamily}");
                });

                rendition.on("relocated", function(location) {
                    currentCfi = location.start.cfi;
                    var progress = book.locations.percentageFromCfi(currentCfi);
                    window.ReactNativeWebView.postMessage(JSON.stringify({
                        type: 'onLocationChange',
                        cfi: currentCfi,
                        progress: progress
                    }));
                });

                book.ready.then(() => {
                    return book.locations.generate(1000);
                }).then(() => {
                    window.ReactNativeWebView.postMessage(JSON.stringify({
                        type: 'onTotalPages',
                        total: book.locations.length()
                    }));
                });
            }

            function updateTheme(mode) {
                var bg = mode === 'dark' ? '#1a1a1a' : (mode === 'sepia' ? '#f4ecd8' : '#ffffff');
                var fg = mode === 'dark' ? '#eeeeee' : (mode === 'sepia' ? '#5b4636' : '#111111');
                rendition.themes.register("custom", {
                    body: { "background-color": bg, "color": fg }
                });
                rendition.themes.select("custom");
                document.body.style.backgroundColor = bg;
            }

            function updateFontSize(size) {
                rendition.themes.fontSize(size + "px");
            }

            function updateFontFamily(family) {
                var fontMap = {
                    'system': 'sans-serif',
                    'serif': 'serif',
                    'monospace': 'monospace'
                };
                var actualFont = fontMap[family] || family;
                rendition.themes.font(actualFont);
                document.body.style.fontFamily = actualFont;
            }

            function nextPage() { rendition.next(); }
            function prevPage() { rendition.prev(); }

            // Start loading when injected
            window.addEventListener('message', (event) => {
                const data = JSON.parse(event.data);
                if (data.type === 'init') init(data.uri, data.location);
                if (data.type === 'next') nextPage();
                if (data.type === 'prev') prevPage();
                if (data.type === 'updateTheme') updateTheme(data.theme);
                if (data.type === 'updateFontSize') updateFontSize(data.size);
                if (data.type === 'updateFontFamily') updateFontFamily(data.family);
            });
        </script>
    </body>
    </html>
    `;

    const onMessage = (event: any) => {
        try {
            const data = JSON.parse(event.nativeEvent.data);
            if (data.type === 'onLoad') setIsLoading(false);
            if (data.type === 'onLocationChange') onLocationChange?.(data.cfi, data.progress);
            if (data.type === 'onTotalPages') onTotalPages?.(data.total);
        } catch (e) {
            console.error("WebView message error:", e);
        }
    };

    useEffect(() => {
        // Delay init until webview is ready
        const timer = setTimeout(() => {
            webViewRef.current?.postMessage(JSON.stringify({ 
                type: 'init', 
                uri: uri, 
                location: initialLocation 
            }));
        }, 500);
        return () => clearTimeout(timer);
    }, [uri]);

    useEffect(() => {
        webViewRef.current?.postMessage(JSON.stringify({ type: 'updateTheme', theme }));
    }, [theme]);

    useEffect(() => {
        webViewRef.current?.postMessage(JSON.stringify({ type: 'updateFontSize', size: fontSize }));
    }, [fontSize]);

    useEffect(() => {
        webViewRef.current?.postMessage(JSON.stringify({ type: 'updateFontFamily', family: fontFamily }));
    }, [fontFamily]);

    return (
        <View style={styles.container}>
            <WebView
                ref={webViewRef}
                originWhitelist={['*']}
                source={{ html: bridgeHtml }}
                onMessage={onMessage}
                style={styles.webview}
                javaScriptEnabled={true}
                domStorageEnabled={true}
                allowFileAccess={true}
                allowFileAccessFromFileURLs={true}
                allowUniversalAccessFromFileURLs={true}
                scrollEnabled={false}
                hideKeyboardAccessoryView={true}
            />
            {isLoading && (
                <View style={[StyleSheet.absoluteFill, styles.loading]}>
                    <ActivityIndicator size="large" color="#3B82F6" />
                </View>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: 'transparent',
    },
    webview: {
        flex: 1,
        backgroundColor: 'transparent',
    },
    loading: {
        backgroundColor: 'rgba(255,255,255,0.8)',
        justifyContent: 'center',
        alignItems: 'center',
    }
});
