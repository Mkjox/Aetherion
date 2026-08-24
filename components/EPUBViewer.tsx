import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { epubJsBundle } from './epubJsBundle';
import { jszipBundle } from './jszipBundle';

export interface EPUBViewerHandle {
    nextPage: () => void;
    prevPage: () => void;
    requestStatus: () => void;
}

interface EPUBViewerProps {
    uri: string;
    initialLocation?: string;
    onLocationChange?: (cfi: string, progress: number, page?: number, total?: number) => void;
    onTotalPages?: (total: number) => void;
    onNavigationTimeout?: () => void;
    fontSize?: number;
    fontFamily?: string;
    theme?: 'light' | 'dark' | 'oled' | 'sepia';
}

export const EPUBViewer = forwardRef<EPUBViewerHandle, EPUBViewerProps>(({
    uri,
    initialLocation,
    onLocationChange,
    onTotalPages,
    onNavigationTimeout,
    fontSize = 16,
    fontFamily = 'system',
    theme = 'light',
}: EPUBViewerProps, ref) => {
    const webViewRef = useRef<WebView>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [webViewReady, setWebViewReady] = useState(false);
    const totalObservedRef = useRef<number | null>(null);
    const seqRef = useRef(0);
    const outstandingRef = useRef(new Map<number, any>());
    const initSentRef = useRef<string | null>(null);

    function postToWebView(payload: any) {
        if (!webViewRef.current) return null;
        try {
            const id = ++seqRef.current;
            payload._id = id;
            outstandingRef.current.set(id, { payload, ts: Date.now() });
            webViewRef.current.postMessage(JSON.stringify(payload));
            console.log(`[WebView SEND ${Date.now()}]`, payload.type, id);
            return id;
        } catch (e) {
            console.error('postToWebView error', e);
            return null;
        }
    }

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
            var queuedAction = null;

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

            function reportStatus() {
                try {
                    var loc = rendition && rendition.currentLocation && rendition.currentLocation();
                    var t = (book && book.locations && book.locations.length && book.locations.length()) || totalLocations || 1;
                    if (loc && loc.start && loc.start.cfi) {
                        reportLocation(loc);
                    } else {
                        // send best-effort status
                        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'onTotalPages', total: t }));
                    }
                } catch (e) {
                    try { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'onTotalPages', total: totalLocations || 1 })); } catch (e) {}
                }
            }

            var _currentEpubPath = null;
            function init(epubPath, location) {
                // if same epub already initialized, just display the requested location
                if (_currentEpubPath === epubPath && book && rendition) {
                    try {
                        rendition.display(location).then(function() {
                            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'onLoad' }));
                            // update theme/size in case they changed
                            updateTheme('${theme}');
                            updateFontSize(${fontSize});
                            updateFontFamily('${fontFamily}');
                        }).catch(function(){});
                    } catch(e) {}
                    return;
                }

                _currentEpubPath = epubPath;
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
                }).catch(function(){});

                rendition.on('relocated', function(location) {
                    currentCfi = location.start.cfi;
                    reportLocation(location);
                    isNavigating = false;
                });

                // only generate locations once per loaded book
                if (!locationsReady) {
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
                    }).catch(function(){});
                }
            }

            function updateTheme(mode) {
                try {
                    if (!rendition || !rendition.themes) return;
                    var bg = mode === 'dark' ? '#1a1a1a' : (mode === 'oled' ? '#000000' : (mode === 'sepia' ? '#f4ecd8' : '#ffffff'));
                    var fg = mode === 'dark' || mode === 'oled' ? '#eeeeee' : (mode === 'sepia' ? '#5b4636' : '#111111');
                    try {
                        rendition.themes.register('custom', {
                            body: { 'background-color': bg, color: fg }
                        });
                    } catch (e) {}
                    try {
                        rendition.themes.select('custom');
                    } catch (e) {}
                    if (document && document.body) {
                        document.body.style.backgroundColor = bg;
                        document.body.style.color = fg;
                    }
                } catch (error) {
                    try {
                        window.ReactNativeWebView.postMessage(JSON.stringify({
                            type: 'webviewError',
                            message: 'theme-apply-failed',
                            stack: error && error.stack ? error.stack : String(error)
                        }));
                    } catch (e) {}
                }
            }

            function updateFontSize(size) {
                try {
                    if (!rendition || !rendition.themes) return;
                    rendition.themes.fontSize(size + 'px');
                } catch (error) {
                    // ignore theme-size failures; keep book readable
                }
            }

            function updateFontFamily(family) {
                try {
                    if (!rendition || !rendition.themes) return;
                    var fontMap = {
                        system: 'sans-serif',
                        serif: 'serif',
                        monospace: 'monospace'
                    };
                    var actualFont = fontMap[family] || family;
                    rendition.themes.font(actualFont);
                    if (document && document.body) {
                        document.body.style.fontFamily = actualFont;
                    }
                } catch (error) {
                    // ignore font-family failures; keep book readable
                }
            }

            function safeTurn(action, cmdId) {
                if (!rendition) return;
                // if already navigating, queue the action to run after relocation/timeout
                if (isNavigating) {
                    queuedAction = { action: action, id: cmdId || null };
                    try { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'cmdQueued', id: cmdId || null })); } catch (e) {}
                    return;
                }

                try { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'actionRequested', id: cmdId || null })); } catch (e) {}
                isNavigating = true;
                var navTimeout = setTimeout(function() {
                    if (isNavigating) {
                        isNavigating = false;
                        try { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'navigationTimeout', id: cmdId || null })); } catch (e) {}
                        // if an action was queued while we were navigating, try it now
                        if (queuedAction) {
                            var nextObj = queuedAction;
                            queuedAction = null;
                            try { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'queuedActionRun', id: nextObj && nextObj.id ? nextObj.id : null })); } catch (e) {}
                            safeTurn(nextObj.action, nextObj.id);
                        }
                    }
                }, 3000);

                Promise.resolve(action()).then(function() {
                    clearTimeout(navTimeout);
                    isNavigating = false;
                    // after successful navigation, if another action was queued, perform it
                    if (queuedAction) {
                        var nextObj = queuedAction;
                        queuedAction = null;
                        try { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'queuedActionRun', id: nextObj && nextObj.id ? nextObj.id : null })); } catch (e) {}
                        safeTurn(nextObj.action, nextObj.id);
                    }
                    try { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'cmdDone', id: cmdId || null })); } catch (e) {}
                }).catch(function(error) {
                    clearTimeout(navTimeout);
                    try {
                        window.ReactNativeWebView.postMessage(JSON.stringify({
                            type: 'webviewPromiseRejection',
                            reason: error && error.toString ? error.toString() : 'page turn failed',
                            id: cmdId || null
                        }));
                    } catch (e) {}
                    isNavigating = false;
                    if (queuedAction) {
                        var nextObj = queuedAction;
                        queuedAction = null;
                        try { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'queuedActionRun', id: nextObj && nextObj.id ? nextObj.id : null })); } catch (e) {}
                        safeTurn(nextObj.action, nextObj.id);
                    }
                });
            }

            function nextPage(cmdId) { safeTurn(function() { return rendition.next(); }, cmdId); }
            function prevPage(cmdId) { safeTurn(function() { return rendition.prev(); }, cmdId); }

            function handleMessage(event) {
                try {
                    const data = JSON.parse(event.data);
                    const incomingId = data && data._id ? data._id : null;
                    // acknowledge receipt of the command
                    try { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'cmdReceived', cmd: data.type, id: incomingId })); } catch (e) {}

                    if (data.type === 'init') init(data.uri, data.location, incomingId);
                    if (data.type === 'next') nextPage(incomingId);
                    if (data.type === 'prev') prevPage(incomingId);
                    if (data.type === 'updateTheme') updateTheme(data.theme);
                    if (data.type === 'updateFontSize') updateFontSize(data.size);
                    if (data.type === 'updateFontFamily') updateFontFamily(data.family);
                    if (data.type === 'requestStatus') reportStatus();
                    if (data.type === 'forceReset') {
                        // force-clear navigation state and queued actions, then report status
                        isNavigating = false;
                        queuedAction = null;
                        try { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'forceResetDone', id: incomingId })); } catch (e) {}
                        reportStatus();
                    }
                    if (data.type === 'flushQueued') {
                        if (queuedAction) {
                            var runObj = queuedAction;
                            queuedAction = null;
                            try { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'queuedActionRun', id: runObj && runObj.id ? runObj.id : null })); } catch (e) {}
                            safeTurn(runObj && runObj.action ? runObj.action : runObj);
                        }
                    }
                } catch (error) {
                    // ignore invalid message payload
                }
            }

            // heartbeat for diagnostics and stuck-state detection
            setInterval(function() {
                try {
                    window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'heartbeat', isNavigating: !!isNavigating, queued: !!queuedAction, total: totalLocations }));
                } catch (e) {}
            }, 2500);

            window.addEventListener('message', handleMessage);
            document.addEventListener('message', handleMessage);
        </script>
    </body>
    </html>
    `;

    const onMessage = (event: any) => {
        try {
            const data = JSON.parse(event.nativeEvent.data);
            console.log(`[WebView RECV ${Date.now()}]`, data.type, data.id ?? data._id ?? null, data);
            // handle ACKs / command lifecycle
            if (data.type === 'cmdDone' && data.id) {
                outstandingRef.current.delete(data.id);
            }
            if (data.type === 'cmdReceived' && data.id) {
                // note receipt; keep until done
            }
            if (data.type === 'cmdQueued' && data.id) {
                // queued on webview side
            }
            if (data.type === 'onLoad') setIsLoading(false);
            if (data.type === 'onLocationChange') onLocationChange?.(data.cfi, data.progress, data.page, data.total);
            if (data.type === 'onTotalPages') {
                // Stabilize total pages: avoid dropping total unexpectedly by taking maximum seen
                const incoming = typeof data.total === 'number' ? data.total : 1;
                const prev = totalObservedRef.current && totalObservedRef.current > 1 ? totalObservedRef.current : null;
                const next = prev && prev > 1 ? Math.max(prev, incoming) : incoming;
                totalObservedRef.current = next;
                onTotalPages?.(next);
            }
            if (data.type === 'navigationTimeout') {
                // notify parent that navigation timed out
                try { onNavigationTimeout?.(); } catch {}
                // ask the webview to report its current status
                try {
                    postToWebView({ type: 'requestStatus' });
                    // also issue a forceReset to clear stuck navigation state in the webview
                    postToWebView({ type: 'forceReset' });
                } catch {}
            }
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
        // don't re-send init for the same uri; avoid interrupting navigation
        if (initSentRef.current === uri) return;
        // if we have outstanding commands, delay init to avoid resetting mid-navigation
        if (outstandingRef.current.size > 0) {
            const t = setTimeout(() => {
                if (initSentRef.current !== uri) {
                    postToWebView({ type: 'init', uri: uri, location: initialLocation });
                    initSentRef.current = uri;
                }
            }, 250);
            return () => clearTimeout(t);
        }
        postToWebView({ type: 'init', uri: uri, location: initialLocation });
        initSentRef.current = uri;
    }, [uri, initialLocation, webViewReady]);

    useImperativeHandle(ref, () => ({
        nextPage: () => {
            if (!webViewReady) return;
            postToWebView({ type: 'next' });
        },
        prevPage: () => {
            if (!webViewReady) return;
            postToWebView({ type: 'prev' });
        },
        requestStatus: () => {
            if (!webViewReady) return;
            postToWebView({ type: 'requestStatus' });
        }
    }), [webViewReady]);

    useEffect(() => {
        if (!webViewReady) return;
        postToWebView({ type: 'updateTheme', theme });
    }, [theme, webViewReady]);

    useEffect(() => {
        if (!webViewReady) return;
        postToWebView({ type: 'updateFontSize', size: fontSize });
    }, [fontSize, webViewReady]);

    useEffect(() => {
        if (!webViewReady) return;
        postToWebView({ type: 'updateFontFamily', family: fontFamily });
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
