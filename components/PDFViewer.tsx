import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from 'react-native';
import PdfView from 'react-native-pdf';
import type { PdfScaleMode } from '../store/themeStore';

interface PDFViewerProps {
    uri: string;
    initialPage?: number;
    scaleMode?: PdfScaleMode;
    onPageChange?: (page: number, pages: number) => void;
    onSingleTap?: () => void;
    isDarkMode?: boolean;
    isOLEDMode?: boolean;
}

export const PDFViewer = React.forwardRef<any, PDFViewerProps>(({
    uri,
    initialPage = 1,
    scaleMode = 'auto',
    onPageChange,
    onSingleTap,
    isDarkMode = false,
    isOLEDMode = false,
}: PDFViewerProps, ref) => {
    const [isLoading, setIsLoading] = useState(true);
    const pdfRef = useRef(null);
    const currentPageRef = useRef(initialPage && initialPage > 0 ? initialPage : 1);
    const { width, height } = useWindowDimensions();
    const isLandscape = width > height;

    const effectiveFitPolicy: 0 | 2 =
        scaleMode === 'width' ? 0 : scaleMode === 'page' ? 2 : (isLandscape ? 2 : 0);

    const handlePageChanged = useCallback((page: number, pages: number) => {
        currentPageRef.current = page;
        onPageChange?.(page, pages);
    }, [onPageChange]);

    const handleSingleTap = useCallback(() => {
        onSingleTap?.();
    }, [onSingleTap]);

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
                page={currentPageRef.current}
                fitPolicy={effectiveFitPolicy}
                enableDoubleTapZoom={true}
                minScale={1.0}
                maxScale={4.0}
                spacing={8}
                showsVerticalScrollIndicator={false}
                showsHorizontalScrollIndicator={false}
                onLoadComplete={(numberOfPages: number) => {
                    setIsLoading(false);
                }}
                onPageChanged={handlePageChanged}
                onPageSingleTap={handleSingleTap}
                onError={(error: any) => {
                    console.error('PDF loading error:', error);
                    setIsLoading(false);
                }}
                style={styles.pdf}
                trustAllCerts={false}
            />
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
