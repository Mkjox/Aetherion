import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { epubJsBundle } from './epubJsBundle';
import { jszipBundle } from './jszipBundle';

export interface TocItem {
    label: string;
    href: string;
    id?: string;
    subitems?: TocItem[];
}

export interface EPUBViewerHandle {
    nextPage: () => void;
    prevPage: () => void;
    goToLocation: (cfi: string) => void;
    goToHref: (href: string) => void;
    goToPercentage: (pct: number) => void;
    searchText: (query: string) => void;
    clearSearch: () => void;
    requestStatus: () => void;
    requestToc: () => void;
}

interface EPUBViewerProps {
    uri: string;
    initialLocation?: string;
    onLocationChange?: (cfi: string, progress: number, page?: number, total?: number) => void;
    onTotalPages?: (total: number) => void;
    onNavigationTimeout?: () => void;
    onSingleTap?: () => void;
    onDoubleTap?: () => void;
    onTocReady?: (toc: TocItem[]) => void;
    onSearchResults?: (results: { cfi: string; excerpt: string }[]) => void;
    fontSize?: number;
    fontFamily?: string;
    lineHeight?: number;
    pageMargin?: number;
    textAlign?: 'left' | 'justify';
    theme?: 'light' | 'dark' | 'oled' | 'sepia';
}

export const EPUBViewer = forwardRef<EPUBViewerHandle, EPUBViewerProps>(({
    uri,
    initialLocation,
    onLocationChange,
    onTotalPages,
    onNavigationTimeout,
    onSingleTap,
    onDoubleTap,
    onTocReady,
    onSearchResults,
    fontSize = 16,
    fontFamily = 'system',
    lineHeight = 1.5,
    pageMargin = 20,
    textAlign = 'left',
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

    const containerBg =
        theme === 'dark' ? '#1a1a1a' :
        theme === 'oled' ? '#000000' :
        theme === 'sepia' ? '#f4ecd8' : '#ffffff';

    const bridgeHtml = `
    <!DOCTYPE html>
    <html>
    <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
        <style>
            html, body {
                margin: 0;
                padding: 0;
                background-color: ${containerBg};
                overflow: hidden;
                width: 100%;
                height: 100%;
                font-family: sans-serif;
                touch-action: pan-y;
            }
            #viewer {
                width: 100vw;
                height: 100vh;
                background-color: ${containerBg};
                overflow: hidden;
            }
            .epub-container, .epub-view {
                background-color: inherit !important;
            }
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
            var pendingPercentage = null;
            var isPercentageNavigating = false;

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
                var viewerW = window.innerWidth || document.documentElement.clientWidth || '100%';
                var viewerH = window.innerHeight || document.documentElement.clientHeight || '100%';
                rendition = book.renderTo('viewer', {
                    width: viewerW,
                    height: viewerH,
                    flow: 'paginated',
                    manager: 'default',
                    spread: 'none'
                });

                function attachTouchHandlers(targetDoc) {
                    if (!targetDoc || targetDoc.__aetherionTouchAttached) return;
                    targetDoc.__aetherionTouchAttached = true;
                    var tStartX = 0;
                    var tStartY = 0;
                    var tStartTime = 0;
                    var pendingSingleTap = null;

                    targetDoc.addEventListener('touchstart', function(e) {
                        if (!e.touches || e.touches.length !== 1) return;
                        tStartX = e.touches[0].screenX;
                        tStartY = e.touches[0].screenY;
                        tStartTime = Date.now();
                    }, { passive: true });

                    targetDoc.addEventListener('touchend', function(e) {
                        if (!e.changedTouches || e.changedTouches.length !== 1) return;
                        var dx = e.changedTouches[0].screenX - tStartX;
                        var dy = e.changedTouches[0].screenY - tStartY;
                        var dt = Date.now() - tStartTime;

                        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
                            if (dx < 0) {
                                nextPage();
                            } else {
                                prevPage();
                            }
                            return;
                        }

                        if (Math.abs(dx) < 12 && Math.abs(dy) < 12 && dt < 350) {
                            var target = e.target;
                            if (target && target.closest && target.closest('a')) return;
                            var clientX = e.changedTouches[0].clientX;
                            var vw = (targetDoc.defaultView && targetDoc.defaultView.innerWidth) || window.innerWidth || 1;
                            var ratio = clientX / vw;
                            if (ratio < 0.22) {
                                prevPage();
                            } else if (ratio > 0.78) {
                                nextPage();
                            } else {
                                if (pendingSingleTap) {
                                    clearTimeout(pendingSingleTap);
                                    pendingSingleTap = null;
                                    try {
                                        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'doubleTap' }));
                                    } catch (err) {}
                                } else {
                                    pendingSingleTap = setTimeout(function() {
                                        pendingSingleTap = null;
                                        try {
                                            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'singleTap' }));
                                        } catch (err) {}
                                    }, 300);
                                }
                            }
                        }
                    }, { passive: true });
                }

                attachTouchHandlers(document);
                if (rendition.hooks && rendition.hooks.content) {
                    rendition.hooks.content.register(function(contents) {
                        if (contents && contents.document) {
                            attachTouchHandlers(contents.document);
                        }
                    });
                }

                var resizeTimer = null;
                window.addEventListener('resize', function() {
                    if (resizeTimer) clearTimeout(resizeTimer);
                    resizeTimer = setTimeout(function() {
                        if (rendition && typeof rendition.resize === 'function') {
                            var w = window.innerWidth || document.documentElement.clientWidth;
                            var h = window.innerHeight || document.documentElement.clientHeight;
                            if (w > 0 && h > 0) {
                                try { rendition.resize(w, h); } catch (e) {}
                            }
                        }
                    }, 150);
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
                    var bg = mode === 'dark' ? '#1a1a1a' : (mode === 'oled' ? '#000000' : (mode === 'sepia' ? '#f4ecd8' : '#ffffff'));
                    var fg = mode === 'dark' || mode === 'oled' ? '#eeeeee' : (mode === 'sepia' ? '#5b4636' : '#111111');
                    if (document && document.documentElement) {
                        document.documentElement.style.backgroundColor = bg;
                    }
                    if (document && document.body) {
                        document.body.style.backgroundColor = bg;
                        document.body.style.color = fg;
                    }
                    var viewerEl = document.getElementById('viewer');
                    if (viewerEl) {
                        viewerEl.style.backgroundColor = bg;
                    }
                    var containers = document.querySelectorAll('.epub-container, .epub-view');
                    for (var i = 0; i < containers.length; i++) {
                        containers[i].style.backgroundColor = bg;
                    }
                    if (!rendition || !rendition.themes) return;
                    try {
                        rendition.themes.register('custom', {
                            html: { 'background-color': bg + ' !important' },
                            body: { 'background-color': bg + ' !important', color: fg + ' !important', 'overflow-wrap': 'break-word' },
                            'img, svg, video': { 'max-width': '100% !important', height: 'auto !important' }
                        });
                    } catch (e) {}
                    try {
                        rendition.themes.select('custom');
                    } catch (e) {}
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

            function goToLocation(cfi) {
                if (!rendition) return;
                try { rendition.display(cfi); } catch(e) {}
            }

            function goToHref(href) {
                if (!rendition) return;
                try { rendition.display(href); } catch(e) {}
            }

            function goToPercentage(pct) {
                if (!book || !locationsReady || !book.locations) return;
                pendingPercentage = Math.max(0, Math.min(1, pct));
                navigateToPendingPercentage();
            }

            function navigateToPendingPercentage() {
                if (isPercentageNavigating || pendingPercentage === null || !book || !book.locations) return;
                var target = pendingPercentage;
                pendingPercentage = null;
                var cfi;
                try {
                    cfi = book.locations.cfiFromPercentage(target);
                } catch(e) {
                    return;
                }
                if (!cfi) return;

                isPercentageNavigating = true;
                rendition.display(cfi).then(function() {
                    isPercentageNavigating = false;
                    navigateToPendingPercentage();
                }).catch(function() {
                    isPercentageNavigating = false;
                    navigateToPendingPercentage();
                });
            }

            function requestToc() {
                if (!book) return;
                book.loaded.navigation.then(function(nav) {
                    var items = [];
                    function walk(arr) {
                        if (!arr) return [];
                        return arr.map(function(it) {
                            return { label: it.label ? it.label.trim() : '', href: it.href || '', subitems: walk(it.subitems) };
                        });
                    }
                    items = walk(nav.toc);
                    try {
                        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'onToc', toc: items }));
                    } catch(e) {}
                }).catch(function(){});
            }

            function searchText(query) {
                if (!book) return;
                var results = [];
                book.loaded.spine.then(function(spine) {
                    var promises = [];
                    spine.each(function(section) {
                        promises.push(section.load(book.load.bind(book)).then(function(contents) {
                            var sectionResults = section.find(query);
                            results = results.concat(sectionResults.map(function(r) {
                                return { cfi: r.cfi, excerpt: r.excerpt || '' };
                            }));
                            section.unload();
                        }).catch(function() {}));
                    });
                    return Promise.all(promises);
                }).then(function() {
                    try {
                        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'onSearchResults', results: results }));
                    } catch(e) {}
                }).catch(function() {
                    try {
                        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'onSearchResults', results: [] }));
                    } catch(e) {}
                });
            }

            function updateLineHeight(lh) {
                try {
                    if (!rendition || !rendition.themes) return;
                    rendition.themes.override('line-height', lh.toString());
                } catch(e) {}
            }

            function updateMargin(margin) {
                try {
                    if (!rendition || !rendition.themes) return;
                    rendition.themes.override('padding', '0 ' + margin + 'px');
                } catch(e) {}
            }

            function updateTextAlign(align) {
                try {
                    if (!rendition || !rendition.themes) return;
                    rendition.themes.override('text-align', align);
                } catch(e) {}
            }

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
                    if (data.type === 'updateLineHeight') updateLineHeight(data.lineHeight);
                    if (data.type === 'updateMargin') updateMargin(data.margin);
                    if (data.type === 'updateTextAlign') updateTextAlign(data.align);
                    if (data.type === 'requestStatus') reportStatus();
                    if (data.type === 'requestToc') requestToc();
                    if (data.type === 'goTo') goToLocation(data.cfi);
                    if (data.type === 'goToHref') goToHref(data.href);
                    if (data.type === 'goToPercentage') goToPercentage(data.pct);
                    if (data.type === 'search') searchText(data.query);
                    if (data.type === 'clearSearch') { /* no-op for now, results are ephemeral */ }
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
            if (data.type === 'singleTap') {
                onSingleTap?.();
                return;
            }
            if (data.type === 'doubleTap') {
                onDoubleTap?.();
                return;
            }
            if (data.type === 'onToc') {
                onTocReady?.(data.toc || []);
                return;
            }
            if (data.type === 'onSearchResults') {
                onSearchResults?.(data.results || []);
                return;
            }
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
        goToLocation: (cfi: string) => {
            if (!webViewReady) return;
            postToWebView({ type: 'goTo', cfi });
        },
        goToHref: (href: string) => {
            if (!webViewReady) return;
            postToWebView({ type: 'goToHref', href });
        },
        goToPercentage: (pct: number) => {
            if (!webViewReady) return;
            postToWebView({ type: 'goToPercentage', pct });
        },
        searchText: (query: string) => {
            if (!webViewReady) return;
            postToWebView({ type: 'search', query });
        },
        clearSearch: () => {
            if (!webViewReady) return;
            postToWebView({ type: 'clearSearch' });
        },
        requestStatus: () => {
            if (!webViewReady) return;
            postToWebView({ type: 'requestStatus' });
        },
        requestToc: () => {
            if (!webViewReady) return;
            postToWebView({ type: 'requestToc' });
        },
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

    useEffect(() => {
        if (!webViewReady) return;
        postToWebView({ type: 'updateLineHeight', lineHeight });
    }, [lineHeight, webViewReady]);

    useEffect(() => {
        if (!webViewReady) return;
        postToWebView({ type: 'updateMargin', margin: pageMargin });
    }, [pageMargin, webViewReady]);

    useEffect(() => {
        if (!webViewReady) return;
        postToWebView({ type: 'updateTextAlign', align: textAlign });
    }, [textAlign, webViewReady]);

    // Auto-request TOC once init is done
    useEffect(() => {
        if (!webViewReady || !initSentRef.current) return;
        const t = setTimeout(() => {
            postToWebView({ type: 'requestToc' });
        }, 500);
        return () => clearTimeout(t);
    }, [webViewReady, uri]);

    return (
        <View style={[styles.container, { backgroundColor: containerBg }]}>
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
                style={[styles.webview, { backgroundColor: containerBg }]}
                containerStyle={{ backgroundColor: containerBg }}
                allowFileAccess={true}
                allowFileAccessFromFileURLs={true}
                allowUniversalAccessFromFileURLs={true}
                scrollEnabled={false}
                hideKeyboardAccessoryView={true}
            />
            {isLoading && (
                <View style={[StyleSheet.absoluteFill, styles.loading, { backgroundColor: containerBg }]}>
                    <ActivityIndicator size="large" color={theme === 'dark' || theme === 'oled' ? '#ffffff' : '#3B82F6'} />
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
