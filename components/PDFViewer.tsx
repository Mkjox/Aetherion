import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import PdfView from 'react-native-pdf';

interface PDFViewerProps {
    uri: string;
    onPageChange?: (page: number, pages: number) => void;
    isDarkMode?: boolean;
    isOLEDMode?: boolean;
}

export const PDFViewer = React.forwardRef<any, PDFViewerProps>(({
    uri,
    onPageChange,
    isDarkMode = false,
    isOLEDMode = false,
}: PDFViewerProps, ref) => {
    const [isLoading, setIsLoading] = useState(true);
    const pdfRef = useRef(null);

    const handlePageChanged = useCallback((page: number, pages: number) => {
        onPageChange?.(page, pages);
    }, [onPageChange]);

    const backgroundColor = isOLEDMode ? '#000000' : (isDarkMode ? '#171717' : '#f3f4f6');

    return (
        <View style={[styles.container, { backgroundColor }]}>
            {isLoading && (
                <View style={styles.loadingContainer}>
                    <ActivityIndicator size="large" color={isDarkMode || isOLEDMode ? '#fff' : '#000'} />
                </View>
            )}
            <PdfView
                ref={pdfRef}
                source={{ uri }}
                onLoadComplete={(numberOfPages: number) => {
                    setIsLoading(false);
                }}
                onPageChanged={handlePageChanged}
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
