import React, { useCallback, useImperativeHandle, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from 'react-native';
import PdfView from 'react-native-pdf';
import type { PdfScaleMode } from '../store/themeStore';

interface PDFViewerProps {
    uri: string;
    initialPage?: number;
    scaleMode?: PdfScaleMode;
    onPageChange?: (page: number, pages: number) => void;
    onSingleTap?: () => void;
    onDoubleTap?: () => void;
    isDarkMode?: boolean;
    isOLEDMode?: boolean;
    nightMode?: boolean;
    marginCrop?: number;
}

export const PDFViewer = React.forwardRef<any, PDFViewerProps>(({
    uri,
    initialPage = 1,
    scaleMode = 'auto',
    onPageChange,
    onSingleTap,
    onDoubleTap,
    isDarkMode = false,
    isOLEDMode = false,
    nightMode = false,
    marginCrop = 8,
}: PDFViewerProps, ref) => {
    const [isLoading, setIsLoading] = useState(true);
    const pdfRef = useRef(null);
    const currentPageRef = useRef(initialPage && initialPage > 0 ? initialPage : 1);
    const [pdfPage, setPdfPage] = useState(initialPage && initialPage > 0 ? initialPage : 1);
    const [pdfScale, setPdfScale] = useState(1);
    const lastScaleRef = useRef(1);
    const { width, height } = useWindowDimensions();
    const isLandscape = width > height;

    const effectiveFitPolicy: 0 | 2 =
        scaleMode === 'width' ? 0 : scaleMode === 'page' ? 2 : (isLandscape ? 2 : 0);

    const handlePageChanged = useCallback((page: number, pages: number) => {
        currentPageRef.current = page;
        lastScaleRef.current = 1;
        setPdfScale(1);
        onPageChange?.(page, pages);
    }, [onPageChange]);

    const handleSingleTap = useCallback(() => {
        onSingleTap?.();
    }, [onSingleTap]);

    const handleScaleChanged = useCallback((scale: number) => {
        const isDoubleTapZoom = Math.abs(scale - lastScaleRef.current * 1.2) < 0.01;
        if (isDoubleTapZoom) {
            lastScaleRef.current = 1;
            setPdfScale(1);
            onDoubleTap?.();
            return;
        }
        lastScaleRef.current = scale;
        setPdfScale(scale);
    }, [onDoubleTap]);

    useImperativeHandle(ref, () => ({
        goToPage: (page: number) => {
            const safePage = Math.max(1, Math.round(page));
            currentPageRef.current = safePage;
            setPdfPage(safePage);
            lastScaleRef.current = 1;
            setPdfScale(1);
        },
    }), []);

    const backgroundColor = isOLEDMode ? '#000000' : (isDarkMode ? '#171717' : '#f3f4f6');

    return (
        <View style={[styles.container, { backgroundColor }]}>
            {isLoading && (
                <View style={styles.loadingContainer}>
                    <ActivityIndicator size="large" color={isDarkMode || isOLEDMode ? '#fff' : '#000'} />
                </View>
            )}
            <PdfView
                key={`pdf-fit-${effectiveFitPolicy}`}
                ref={pdfRef}
                source={{ uri }}
                page={pdfPage}
                scale={pdfScale}
                horizontal={true}
                enablePaging={true}
                fitPolicy={effectiveFitPolicy}
                enableDoubleTapZoom={false}
                minScale={1.0}
                maxScale={4.0}
                spacing={marginCrop}
                showsVerticalScrollIndicator={false}
                showsHorizontalScrollIndicator={false}
                onLoadComplete={(numberOfPages: number) => {
                    setIsLoading(false);
                }}
                onPageChanged={handlePageChanged}
                onScaleChanged={handleScaleChanged}
                onPageSingleTap={handleSingleTap}
                onError={(error: any) => {
                    console.error('PDF loading error:', error);
                    setIsLoading(false);
                }}
                style={[styles.pdf, { backgroundColor }]}
                trustAllCerts={false}
            />
            {nightMode && (
                <View
                    pointerEvents="none"
                    style={[StyleSheet.absoluteFillObject, { backgroundColor: '#b6b6b6', opacity: 0.35, mixBlendMode: 'multiply' }]}
                />
            )}
        </View>
    );
});

PDFViewer.displayName = 'PDFViewer';

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    pdf: {
        flex: 1,
    },
    loadingContainer: {
        ...StyleSheet.absoluteFillObject,
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 100,
    },
});
