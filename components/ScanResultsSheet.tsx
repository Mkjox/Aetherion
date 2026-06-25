import { useThemeStore } from '@/store/themeStore';
import React, { useCallback, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Dimensions,
    FlatList,
    Modal,
    Pressable,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import Animated, {
    FadeIn,
    FadeOut,
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';
import { IconSymbol } from './ui/icon-symbol';

export interface ScannedFile {
    path: string;
    name: string;
    size: number;
    folder: string; // Parent folder display name
    folderPath: string; // Full parent folder path
}

interface FolderGroup {
    folder: string;
    folderPath: string;
    files: ScannedFile[];
}

interface ScanResultsSheetProps {
    isVisible: boolean;
    isScanning: boolean;
    scannedFiles: ScannedFile[];
    scanProgress: string;
    onClose: () => void;
    onImportSelected: (files: ScannedFile[]) => void;
    alreadyImportedNames: Set<string>;
}

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

export const ScanResultsSheet = ({
    isVisible,
    isScanning,
    scannedFiles,
    scanProgress,
    onClose,
    onImportSelected,
    alreadyImportedNames,
}: ScanResultsSheetProps) => {
    const { mode } = useThemeStore();
    const isLight = mode === 'light';

    const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());
    const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
    const [isImporting, setIsImporting] = useState(false);

    // Group files by folder
    const folderGroups = useMemo(() => {
        const groups = new Map<string, FolderGroup>();
        scannedFiles.forEach((file) => {
            if (!groups.has(file.folderPath)) {
                groups.set(file.folderPath, {
                    folder: file.folder,
                    folderPath: file.folderPath,
                    files: [],
                });
            }
            groups.get(file.folderPath)!.files.push(file);
        });
        // Sort by folder name, then sort files within each group by name
        const sorted = Array.from(groups.values()).sort((a, b) =>
            a.folder.localeCompare(b.folder)
        );
        sorted.forEach((g) => g.files.sort((a, b) => a.name.localeCompare(b.name)));
        return sorted;
    }, [scannedFiles]);

    // Auto-expand all folders when scanning completes
    React.useEffect(() => {
        if (!isScanning && folderGroups.length > 0 && expandedFolders.size === 0) {
            // Auto-expand first 3 folders for quick preview
            const firstFew = folderGroups.slice(0, 3).map((g) => g.folderPath);
            setExpandedFolders(new Set(firstFew));
        }
    }, [isScanning, folderGroups]);

    // Reset state when closed
    React.useEffect(() => {
        if (!isVisible) {
            setSelectedFiles(new Set());
            setExpandedFolders(new Set());
            setIsImporting(false);
        }
    }, [isVisible]);

    const toggleFolder = useCallback((folderPath: string) => {
        setExpandedFolders((prev) => {
            const next = new Set(prev);
            if (next.has(folderPath)) next.delete(folderPath);
            else next.add(folderPath);
            return next;
        });
    }, []);

    const toggleFileSelection = useCallback((filePath: string) => {
        setSelectedFiles((prev) => {
            const next = new Set(prev);
            if (next.has(filePath)) next.delete(filePath);
            else next.add(filePath);
            return next;
        });
    }, []);

    const toggleFolderSelection = useCallback(
        (group: FolderGroup) => {
            const importableFiles = group.files.filter(
                (f) => !alreadyImportedNames.has(f.name.replace(/\.[^/.]+$/, ''))
            );
            const allSelected = importableFiles.every((f) =>
                selectedFiles.has(f.path)
            );

            setSelectedFiles((prev) => {
                const next = new Set(prev);
                if (allSelected) {
                    importableFiles.forEach((f) => next.delete(f.path));
                } else {
                    importableFiles.forEach((f) => next.add(f.path));
                }
                return next;
            });
        },
        [selectedFiles, alreadyImportedNames]
    );

    const selectAll = useCallback(() => {
        const all = scannedFiles
            .filter((f) => !alreadyImportedNames.has(f.name.replace(/\.[^/.]+$/, '')))
            .map((f) => f.path);
        setSelectedFiles(new Set(all));
    }, [scannedFiles, alreadyImportedNames]);

    const deselectAll = useCallback(() => {
        setSelectedFiles(new Set());
    }, []);

    const handleImport = async () => {
        const filesToImport = scannedFiles.filter((f) =>
            selectedFiles.has(f.path)
        );
        if (filesToImport.length === 0) return;
        setIsImporting(true);
        await onImportSelected(filesToImport);
        setIsImporting(false);
    };

    const importableCount = scannedFiles.filter(
        (f) => !alreadyImportedNames.has(f.name.replace(/\.[^/.]+$/, ''))
    ).length;

    const allSelected =
        importableCount > 0 && selectedFiles.size === importableCount;

    const renderFolderHeader = (group: FolderGroup) => {
        const isExpanded = expandedFolders.has(group.folderPath);
        const importableInFolder = group.files.filter(
            (f) => !alreadyImportedNames.has(f.name.replace(/\.[^/.]+$/, ''))
        );
        const selectedInFolder = importableInFolder.filter((f) =>
            selectedFiles.has(f.path)
        ).length;
        const allFolderSelected =
            importableInFolder.length > 0 &&
            selectedInFolder === importableInFolder.length;

        return (
            <TouchableOpacity
                onPress={() => toggleFolder(group.folderPath)}
                activeOpacity={0.7}
                style={[
                    styles.folderHeader,
                    {
                        backgroundColor: isLight
                            ? 'rgba(0,0,0,0.03)'
                            : 'rgba(255,255,255,0.05)',
                    },
                ]}
            >
                <TouchableOpacity
                    onPress={() => toggleFolderSelection(group)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    style={styles.checkboxArea}
                >
                    <View
                        style={[
                            styles.checkbox,
                            allFolderSelected && styles.checkboxChecked,
                            {
                                borderColor: allFolderSelected
                                    ? '#6366f1'
                                    : isLight
                                    ? '#d1d5db'
                                    : '#4b5563',
                            },
                        ]}
                    >
                        {allFolderSelected && (
                            <IconSymbol
                                name="checkmark.circle.fill"
                                size={16}
                                color="#fff"
                            />
                        )}
                    </View>
                </TouchableOpacity>

                <IconSymbol
                    name="folder"
                    size={22}
                    color={isLight ? '#f59e0b' : '#fbbf24'}
                />
                <View style={styles.folderInfo}>
                    <Text
                        numberOfLines={1}
                        style={[
                            styles.folderName,
                            { color: isLight ? '#1f2937' : '#f3f4f6' },
                        ]}
                    >
                        {group.folder}
                    </Text>
                    <Text style={styles.folderCount}>
                        {group.files.length} PDF{group.files.length !== 1 ? 's' : ''}
                    </Text>
                </View>
                <IconSymbol
                    name={isExpanded ? 'chevron.up' : 'chevron.down'}
                    size={18}
                    color={isLight ? '#9ca3af' : '#6b7280'}
                />
            </TouchableOpacity>
        );
    };

    const renderFileItem = (file: ScannedFile) => {
        const nameWithoutExt = file.name.replace(/\.[^/.]+$/, '');
        const isAlreadyImported = alreadyImportedNames.has(nameWithoutExt);
        const isSelected = selectedFiles.has(file.path);

        return (
            <Animated.View
                entering={FadeIn.duration(150)}
                key={file.path}
                style={[
                    styles.fileItem,
                    {
                        backgroundColor: isSelected
                            ? isLight
                                ? 'rgba(99,102,241,0.08)'
                                : 'rgba(99,102,241,0.15)'
                            : 'transparent',
                    },
                ]}
            >
                <TouchableOpacity
                    onPress={() => !isAlreadyImported && toggleFileSelection(file.path)}
                    disabled={isAlreadyImported}
                    style={styles.checkboxArea}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                    <View
                        style={[
                            styles.checkbox,
                            isSelected && styles.checkboxChecked,
                            isAlreadyImported && styles.checkboxDisabled,
                            {
                                borderColor: isAlreadyImported
                                    ? '#22c55e'
                                    : isSelected
                                    ? '#6366f1'
                                    : isLight
                                    ? '#d1d5db'
                                    : '#4b5563',
                                backgroundColor: isAlreadyImported
                                    ? '#22c55e'
                                    : isSelected
                                    ? '#6366f1'
                                    : 'transparent',
                            },
                        ]}
                    >
                        {(isSelected || isAlreadyImported) && (
                            <IconSymbol
                                name="checkmark.circle.fill"
                                size={14}
                                color="#fff"
                            />
                        )}
                    </View>
                </TouchableOpacity>

                <View style={styles.fileInfo}>
                    <Text
                        numberOfLines={1}
                        style={[
                            styles.fileName,
                            {
                                color: isAlreadyImported
                                    ? isLight
                                        ? '#9ca3af'
                                        : '#6b7280'
                                    : isLight
                                    ? '#374151'
                                    : '#e5e7eb',
                            },
                        ]}
                    >
                        {nameWithoutExt}
                    </Text>
                    <Text style={styles.fileSize}>
                        {file.size > 1024 * 1024
                            ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
                            : `${(file.size / 1024).toFixed(0)} KB`}
                        {isAlreadyImported && '  •  Already in library'}
                    </Text>
                </View>
            </Animated.View>
        );
    };

    const renderGroup = ({ item: group }: { item: FolderGroup }) => {
        const isExpanded = expandedFolders.has(group.folderPath);
        return (
            <View style={styles.folderGroup}>
                {renderFolderHeader(group)}
                {isExpanded &&
                    group.files.map((file) => renderFileItem(file))}
            </View>
        );
    };

    return (
        <Modal
            visible={isVisible}
            transparent
            animationType="slide"
            onRequestClose={onClose}
        >
            <View
                style={[
                    styles.container,
                    { backgroundColor: isLight ? '#f9fafb' : '#0a0a0a' },
                ]}
            >
                {/* Header */}
                <View
                    style={[
                        styles.header,
                        {
                            backgroundColor: isLight ? '#fff' : '#141414',
                            borderBottomColor: isLight
                                ? 'rgba(0,0,0,0.06)'
                                : 'rgba(255,255,255,0.06)',
                        },
                    ]}
                >
                    <TouchableOpacity
                        onPress={onClose}
                        style={[
                            styles.closeBtn,
                            {
                                backgroundColor: isLight
                                    ? '#f3f4f6'
                                    : 'rgba(255,255,255,0.1)',
                            },
                        ]}
                    >
                        <IconSymbol
                            name="xmark"
                            size={18}
                            color={isLight ? '#374151' : '#d1d5db'}
                        />
                    </TouchableOpacity>

                    <View style={styles.headerCenter}>
                        <Text
                            style={[
                                styles.headerTitle,
                                { color: isLight ? '#111827' : '#f9fafb' },
                            ]}
                        >
                            {isScanning ? 'Scanning Device' : 'Scan Results'}
                        </Text>
                        <Text style={styles.headerSubtitle}>
                            {isScanning
                                ? scanProgress
                                : `${scannedFiles.length} PDF${scannedFiles.length !== 1 ? 's' : ''} found in ${folderGroups.length} folder${folderGroups.length !== 1 ? 's' : ''}`}
                        </Text>
                    </View>

                    {!isScanning && scannedFiles.length > 0 && (
                        <TouchableOpacity
                            onPress={allSelected ? deselectAll : selectAll}
                            style={[
                                styles.selectAllBtn,
                                {
                                    backgroundColor: allSelected
                                        ? '#6366f1'
                                        : isLight
                                        ? '#f3f4f6'
                                        : 'rgba(255,255,255,0.1)',
                                },
                            ]}
                        >
                            <Text
                                style={[
                                    styles.selectAllText,
                                    {
                                        color: allSelected
                                            ? '#fff'
                                            : isLight
                                            ? '#6366f1'
                                            : '#a5b4fc',
                                    },
                                ]}
                            >
                                {allSelected ? 'None' : 'All'}
                            </Text>
                        </TouchableOpacity>
                    )}
                </View>

                {/* Content */}
                {isScanning ? (
                    <View style={styles.scanningContainer}>
                        <View
                            style={[
                                styles.scanningCard,
                                {
                                    backgroundColor: isLight
                                        ? '#fff'
                                        : 'rgba(255,255,255,0.05)',
                                },
                            ]}
                        >
                            <ActivityIndicator
                                size="large"
                                color="#6366f1"
                            />
                            <Text
                                style={[
                                    styles.scanningTitle,
                                    { color: isLight ? '#1f2937' : '#f3f4f6' },
                                ]}
                            >
                                Searching for PDFs...
                            </Text>
                            <Text style={styles.scanningStatus}>
                                {scanProgress}
                            </Text>
                            {scannedFiles.length > 0 && (
                                <View style={styles.scanningCount}>
                                    <Text
                                        style={[
                                            styles.scanningCountNumber,
                                            {
                                                color: isLight
                                                    ? '#6366f1'
                                                    : '#a5b4fc',
                                            },
                                        ]}
                                    >
                                        {scannedFiles.length}
                                    </Text>
                                    <Text style={styles.scanningCountLabel}>
                                        PDFs found so far
                                    </Text>
                                </View>
                            )}
                        </View>
                    </View>
                ) : scannedFiles.length === 0 ? (
                    <View style={styles.emptyContainer}>
                        <IconSymbol
                            name="doc.text.magnifyingglass"
                            size={64}
                            color={isLight ? '#d1d5db' : '#333'}
                        />
                        <Text
                            style={[
                                styles.emptyTitle,
                                { color: isLight ? '#6b7280' : '#6b7280' },
                            ]}
                        >
                            No PDFs Found
                        </Text>
                        <Text style={styles.emptySubtitle}>
                            We couldn't find any PDF files on your device
                        </Text>
                    </View>
                ) : (
                    <FlatList
                        data={folderGroups}
                        keyExtractor={(item) => item.folderPath}
                        renderItem={renderGroup}
                        contentContainerStyle={styles.listContent}
                        showsVerticalScrollIndicator={false}
                    />
                )}

                {/* Bottom Import Bar */}
                {!isScanning && selectedFiles.size > 0 && (
                    <Animated.View
                        entering={FadeIn.duration(200)}
                        style={[
                            styles.importBar,
                            {
                                backgroundColor: isLight ? '#fff' : '#1a1a1a',
                                borderTopColor: isLight
                                    ? 'rgba(0,0,0,0.06)'
                                    : 'rgba(255,255,255,0.06)',
                            },
                        ]}
                    >
                        <View style={styles.importInfo}>
                            <Text
                                style={[
                                    styles.importCount,
                                    { color: isLight ? '#1f2937' : '#f3f4f6' },
                                ]}
                            >
                                {selectedFiles.size} selected
                            </Text>
                        </View>
                        <TouchableOpacity
                            onPress={handleImport}
                            disabled={isImporting}
                            style={[
                                styles.importButton,
                                isImporting && { opacity: 0.7 },
                            ]}
                            activeOpacity={0.8}
                        >
                            {isImporting ? (
                                <ActivityIndicator size="small" color="#fff" />
                            ) : (
                                <>
                                    <IconSymbol
                                        name="square.and.arrow.down"
                                        size={18}
                                        color="#fff"
                                    />
                                    <Text style={styles.importButtonText}>
                                        Import
                                    </Text>
                                </>
                            )}
                        </TouchableOpacity>
                    </Animated.View>
                )}
            </View>
        </Modal>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingTop: 56,
        paddingBottom: 16,
        borderBottomWidth: 1,
    },
    closeBtn: {
        width: 36,
        height: 36,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerCenter: {
        flex: 1,
        marginLeft: 12,
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: '900',
        letterSpacing: -0.5,
    },
    headerSubtitle: {
        fontSize: 13,
        color: '#6b7280',
        fontWeight: '600',
        marginTop: 2,
    },
    selectAllBtn: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 10,
    },
    selectAllText: {
        fontSize: 13,
        fontWeight: '800',
    },
    // Scanning state
    scanningContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 32,
    },
    scanningCard: {
        width: '100%',
        borderRadius: 24,
        padding: 40,
        alignItems: 'center',
    },
    scanningTitle: {
        fontSize: 18,
        fontWeight: '800',
        marginTop: 24,
        letterSpacing: -0.3,
    },
    scanningStatus: {
        fontSize: 13,
        color: '#6b7280',
        fontWeight: '600',
        marginTop: 8,
        textAlign: 'center',
    },
    scanningCount: {
        marginTop: 24,
        alignItems: 'center',
    },
    scanningCountNumber: {
        fontSize: 36,
        fontWeight: '900',
        letterSpacing: -1,
    },
    scanningCountLabel: {
        fontSize: 13,
        color: '#6b7280',
        fontWeight: '600',
        marginTop: 4,
    },
    // Empty state
    emptyContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 32,
    },
    emptyTitle: {
        fontSize: 20,
        fontWeight: '800',
        marginTop: 20,
    },
    emptySubtitle: {
        fontSize: 14,
        color: '#9ca3af',
        fontWeight: '600',
        marginTop: 8,
        textAlign: 'center',
    },
    // List
    listContent: {
        padding: 16,
        paddingBottom: 120,
    },
    folderGroup: {
        marginBottom: 12,
        borderRadius: 16,
        overflow: 'hidden',
    },
    folderHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 14,
        borderRadius: 16,
        gap: 10,
    },
    folderInfo: {
        flex: 1,
    },
    folderName: {
        fontSize: 15,
        fontWeight: '800',
    },
    folderCount: {
        fontSize: 12,
        color: '#6b7280',
        fontWeight: '600',
        marginTop: 2,
    },
    // File items
    fileItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        paddingHorizontal: 14,
        marginLeft: 16,
        borderRadius: 12,
    },
    checkboxArea: {
        marginRight: 12,
    },
    checkbox: {
        width: 22,
        height: 22,
        borderRadius: 7,
        borderWidth: 2,
        justifyContent: 'center',
        alignItems: 'center',
    },
    checkboxChecked: {
        backgroundColor: '#6366f1',
        borderColor: '#6366f1',
    },
    checkboxDisabled: {
        backgroundColor: '#22c55e',
        borderColor: '#22c55e',
    },
    fileInfo: {
        flex: 1,
    },
    fileName: {
        fontSize: 14,
        fontWeight: '700',
    },
    fileSize: {
        fontSize: 11,
        color: '#9ca3af',
        fontWeight: '600',
        marginTop: 2,
    },
    // Import bar
    importBar: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingVertical: 16,
        paddingBottom: 36,
        borderTopWidth: 1,
    },
    importInfo: {
        flex: 1,
    },
    importCount: {
        fontSize: 16,
        fontWeight: '800',
    },
    importButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#6366f1',
        paddingHorizontal: 24,
        paddingVertical: 14,
        borderRadius: 14,
        gap: 8,
    },
    importButtonText: {
        color: '#fff',
        fontSize: 15,
        fontWeight: '800',
    },
});
