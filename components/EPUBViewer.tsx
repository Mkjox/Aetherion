import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { epubJsBundle } from './epubJsBundle';
import { jszipBundle } from './jszipBundle';

export interface EPUBViewerHandle {
    nextPage: () => void;
    prevPage: () => void;
}

interface EPUBViewerProps {
    uri: string;
    initialLocation?: string;
    onLocationChange?: (cfi: string, progress: number, page?: number, total?: number) => void;
    onTotalPages?: (total: number) => void;
    fontSize?: number;
    fontFamily?: string;
    theme?: 'light' | 'dark' | 'sepia';
}

export const EPUBViewer = forwardRef<EPUBViewerHandle, EPUBViewerProps>(({
    uri,
    initialLocation,
    onLocationChange,
    onTotalPages,
    fontSize = 16,
    fontFamily = 'system',
    theme = 'light'
}: EPUBViewerProps, ref) => {
    const webViewRef = useRef<WebView>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [webViewReady, setWebViewReady] = useState(false);

    const bridgeHtml = `
    <!DOCTYPE html>
    <html>
    <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
        <style>
            body { margin: 0; padding: 0; background: transparent; overflow: hidden; height: 100vh; font-family: sans-serif; }
            #viewer { height: 100vh; width: 100vw; }
        </style>
    </head>
    <body>
        <div id="viewer"></div>
        <script>
            const jszipCode = ${JSON.stringify(jszipBundle)};
            const epubCode = ${JSON.stringify(epubJsBundle)};

            function injectScript(code) {
                const script = document.createElement('script');
                script.type = 'text/javascript';
                script.text = code;
                document.head.appendChild(script);
            }

            injectScript(jszipCode);
            injectScript(epubCode);

            function reportReady() {
                if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
                    window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'webviewReady' }));
                }
            }

            window.onerror = function(message, source, lineno, colno, error) {
                if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
                    window.ReactNativeWebView.postMessage(JSON.stringify({
                        type: 'webviewError',
                        message: message,
                        source: source,
                        lineno: lineno,
                        colno: colno,
                        stack: error && error.stack
                    }));
                }
            };

            window.onunhandledrejection = function(event) {
                if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
                    window.ReactNativeWebView.postMessage(JSON.stringify({
                        type: 'webviewPromiseRejection',
                        reason: event.reason && event.reason.toString()
                    }));
                }
            };

            reportReady();

            var book;
            var rendition;
            var currentCfi;
            var isNavigating = false;
            var locationsReady = false;
            var totalLocations = 0;

            function reportLocation(location) {
                if (!book || !location || !location.start || !location.start.cfi) return;

                var cfi = location.start.cfi;
                var progress = 0;
                var page = 1;
                var total = totalLocations || 1;

                if (locationsReady && book.locations) {
                    progress = book.locations.percentageFromCfi(cfi);
                    page = Math.max(1, Math.ceil(progress * total));
                    // Ensure last page is reachable
                    if (progress >= 0.99) page = total;
                } else if (location.start.percentage !== undefined) {
                    progress = location.start.percentage;
                    page = Math.max(1, Math.round(progress * total));
                }

                window.ReactNativeWebView.postMessage(JSON.stringify({
                    type: 'onLocationChange',
                    cfi: cfi,
                    progress: progress,
                    page: page,
                    total: total
                }));
            }

            function init(epubPath, location) {
                book = ePub(epubPath);
                rendition = book.renderTo('viewer', {
                    width: '100%',
                    height: '100%',
                    flow: 'paginated',
                    manager: 'default',
                    spread: 'none'
                });

                rendition.display(location).then(function() {
                    window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'onLoad' }));
                    updateTheme('${theme}');
                    updateFontSize(${fontSize});
                    updateFontFamily('${fontFamily}');
                });

                rendition.on('relocated', function(location) {
                    currentCfi = location.start.cfi;
                    reportLocation(location);
                    isNavigating = false;
                });

                book.ready.then(function() {
                    return book.locations.generate(1000);
                }).then(function() {
                    totalLocations = Math.max(1, book.locations.length());
                    locationsReady = true;
                    window.ReactNativeWebView.postMessage(JSON.stringify({
                        type: 'onTotalPages',
                        total: totalLocations
                    }));
                    // Re-report current location with accurate global page numbers
                    if (rendition && rendition.currentLocation) {
                        try {
                            var loc = rendition.currentLocation();
                            if (loc) reportLocation(loc);
                        } catch(e) { /* rendition may not be fully ready */ }
                    }
                });
            }

            function updateTheme(mode) {
                if (!rendition || !rendition.themes) return;
                var bg = mode === 'dark' ? '#1a1a1a' : (mode === 'sepia' ? '#f4ecd8' : '#ffffff');
                var fg = mode === 'dark' ? '#eeeeee' : (mode === 'sepia' ? '#5b4636' : '#111111');
                rendition.themes.register('custom', {
                    body: { 'background-color': bg, color: fg }
                });
                rendition.themes.select('custom');
                document.body.style.backgroundColor = bg;
            }

            function updateFontSize(size) {
                if (!rendition || !rendition.themes) return;
                rendition.themes.fontSize(size + 'px');
            }

            function updateFontFamily(family) {
                if (!rendition || !rendition.themes) return;
                var fontMap = {
                    system: 'sans-serif',
                    serif: 'serif',
                    monospace: 'monospace'
                };
                var actualFont = fontMap[family] || family;
                rendition.themes.font(actualFont);
                document.body.style.fontFamily = actualFont;
            }

            function safeTurn(action) {
                if (!rendition || isNavigating) return;
                isNavigating = true;
                window.setTimeout(function() {
                    if (isNavigating) {
                        isNavigating = false;
                    }
                }, 1500);
                Promise.resolve(action()).catch(function(error) {
                    window.ReactNativeWebView.postMessage(JSON.stringify({
                        type: 'webviewPromiseRejection',
                        reason: error && error.toString ? error.toString() : 'page turn failed'
                    }));
                    isNavigating = false;
                });
            }

            function nextPage() { safeTurn(function() { return rendition.next(); }); }
            function prevPage() { safeTurn(function() { return rendition.prev(); }); }

            function handleMessage(event) {
                try {
                    const data = JSON.parse(event.data);
                    if (data.type === 'init') init(data.uri, data.location);
                    if (data.type === 'next') nextPage();
                    if (data.type === 'prev') prevPage();
                    if (data.type === 'updateTheme') updateTheme(data.theme);
                    if (data.type === 'updateFontSize') updateFontSize(data.size);
                    if (data.type === 'updateFontFamily') updateFontFamily(data.family);
                } catch (error) {
                    // ignore invalid message payload
                }
            }

            window.addEventListener('message', handleMessage);
            document.addEventListener('message', handleMessage);
        </script>
    </body>
    </html>
    `;

    const onMessage = (event: any) => {
        try {
            const data = JSON.parse(event.nativeEvent.data);
            if (data.type === 'onLoad') setIsLoading(false);
            if (data.type === 'onLocationChange') onLocationChange?.(data.cfi, data.progress, data.page, data.total);
            if (data.type === 'onTotalPages') onTotalPages?.(data.total);
            if (data.type === 'webviewReady') {
                setWebViewReady(true);
                return;
            }
            if (data.type === 'webviewError' || data.type === 'webviewPromiseRejection') {
                console.error('EPUB WebView error:', data);
                setIsLoading(false);
                return;
            }
        } catch (e) {
            console.error('WebView message error:', e);
        }
    };

    useEffect(() => {
        if (!webViewReady) return;
        webViewRef.current?.postMessage(JSON.stringify({
            type: 'init',
            uri: uri,
            location: initialLocation
        }));
    }, [uri, initialLocation, webViewReady]);

    useImperativeHandle(ref, () => ({
        nextPage: () => {
            if (!webViewReady) return;
            webViewRef.current?.postMessage(JSON.stringify({ type: 'next' }));
        },
        prevPage: () => {
            if (!webViewReady) return;
            webViewRef.current?.postMessage(JSON.stringify({ type: 'prev' }));
        }
    }), [webViewReady]);

    useEffect(() => {
        if (!webViewReady) return;
        webViewRef.current?.postMessage(JSON.stringify({ type: 'updateTheme', theme }));
    }, [theme, webViewReady]);

    useEffect(() => {
        if (!webViewReady) return;
        webViewRef.current?.postMessage(JSON.stringify({ type: 'updateFontSize', size: fontSize }));
    }, [fontSize, webViewReady]);

    useEffect(() => {
        if (!webViewReady) return;
        webViewRef.current?.postMessage(JSON.stringify({ type: 'updateFontFamily', family: fontFamily }));
    }, [fontFamily, webViewReady]);

    return (
        <View style={styles.container}>
            <WebView
                ref={webViewRef}
                originWhitelist={['*']}
                source={{ html: bridgeHtml, baseUrl: 'file://' }}
                onMessage={onMessage}
                onLoadEnd={() => setWebViewReady(true)}
                onError={(event) => {
                    console.error('WebView load error:', event.nativeEvent);
                    setIsLoading(false);
                }}
                onHttpError={(event) => {
                    console.error('WebView HTTP error:', event.nativeEvent);
                    setIsLoading(false);
                }}
                javaScriptEnabled={true}
                style={styles.webview}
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
});

EPUBViewer.displayName = 'EPUBViewer';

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
