import { Book } from '@/store/bookStore';
import { useThemeStore } from '@/store/themeStore';
import React, { useEffect } from 'react';
import { Dimensions, Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { IconSymbol } from './ui/icon-symbol';

interface BookOptionsSheetProps {
    book: Book | null;
    isVisible: boolean;
    onClose: () => void;
    onToggleFinished: () => void;
    onDelete: () => void;
    onRead: () => void;
    onManageTags: () => void;
}

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

export const BookOptionsSheet = ({
    book,
    isVisible,
    onClose,
    onToggleFinished,
    onDelete,
    onRead,
    onManageTags
}: BookOptionsSheetProps) => {
    const { mode } = useThemeStore();
    const isLight = mode === 'light';
    
    // Animation shared value
    const translateY = useSharedValue(SCREEN_HEIGHT);

    useEffect(() => {
        if (isVisible) {
            translateY.value = withTiming(0, { duration: 250 });
        } else {
            translateY.value = withTiming(SCREEN_HEIGHT, { duration: 200 });
        }
    }, [isVisible]);

    const animatedStyle = useAnimatedStyle(() => ({
        transform: [{ translateY: translateY.value }]
    }));

    if (!book) return null;

    const isFinished = book.tags?.includes('Finished');

    return (
        <Modal
            visible={isVisible}
            transparent
            animationType="none"
            onRequestClose={onClose}
        >
            <View style={styles.overlay}>
                <Pressable style={StyleSheet.absoluteFill} onPress={onClose}>
                    <Animated.View 
                        style={[
                            styles.backdrop, 
                            { backgroundColor: isLight ? 'rgba(0,0,0,0.3)' : 'rgba(255,255,255,0.05)' }
                        ]} 
                    />
                </Pressable>

                <Animated.View 
                    style={[
                        styles.sheet, 
                        animatedStyle,
                        { backgroundColor: isLight ? '#fff' : '#1a1a1a' }
                    ]}
                >
                    {/* Header Handle */}
                    <View style={[styles.handle, { backgroundColor: isLight ? '#e5e7eb' : '#333' }]} />

                    {/* Book Info */}
                    <View style={styles.header}>
                        <View style={[styles.bookIcon, { backgroundColor: isLight ? '#f3f4f6' : '#262626' }]}>
                            <IconSymbol name="book" size={24} color={isLight ? '#000' : '#fff'} />
                        </View>
                        <View style={styles.headerText}>
                            <Text numberOfLines={1} style={[styles.title, { color: isLight ? '#000' : '#fff' }]}>
                                {book.name}
                            </Text>
                            <Text style={styles.subtitle}>
                                {book.type.toUpperCase()} • {(book.size || 0) > 1024 * 1024 ? `${((book.size || 0) / (1024 * 1024)).toFixed(1)} MB` : `${((book.size || 0) / 1024).toFixed(0)} KB`}
                            </Text>
                        </View>
                    </View>

                    {/* Actions */}
                    <View style={styles.content}>
                        <ActionItem 
                            label="Open Reader" 
                            icon="paperplane.fill" 
                            onPress={onRead} 
                            isLight={isLight} 
                        />
                        <ActionItem 
                            label={isFinished ? "Mark as Reading" : "Mark as Finished"} 
                            icon={isFinished ? "book" : "book.closed"} 
                            onPress={onToggleFinished} 
                            isLight={isLight} 
                        />
                        <ActionItem 
                            label="Manage Tags" 
                            icon="gear" 
                            onPress={onManageTags} 
                            isLight={isLight} 
                        />
                        
                        <View style={[styles.divider, { backgroundColor: isLight ? '#f3f4f6' : '#333' }]} />
                        
                        <ActionItem 
                            label="Remove from Library" 
                            icon="minus" 
                            onPress={onDelete} 
                            isLight={isLight} 
                            destructive
                        />
                    </View>
                </Animated.View>
            </View>
        </Modal>
    );
};

interface ActionItemProps {
    label: string;
    icon: any;
    onPress: () => void;
    isLight: boolean;
    destructive?: boolean;
}

const ActionItem = ({ label, icon, onPress, isLight, destructive }: ActionItemProps) => {
    return (
        <TouchableOpacity 
            onPress={onPress} 
            style={styles.actionItem} 
            activeOpacity={0.6}
        >
            <View style={[styles.actionIcon, { backgroundColor: destructive ? 'rgba(239,68,68,0.1)' : (isLight ? '#f9fafb' : '#262626') }]}>
                <IconSymbol name={icon} size={20} color={destructive ? '#ef4444' : (isLight ? '#4b5563' : '#d1d5db')} />
            </View>
            <Text style={[
                styles.actionLabel, 
                { color: destructive ? '#ef4444' : (isLight ? '#1f2937' : '#f3f4f6') }
            ]}>
                {label}
            </Text>
            <IconSymbol name="chevron.right" size={16} color={isLight ? '#d1d5db' : '#4b5563'} />
        </TouchableOpacity>
    );
};

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        justifyContent: 'flex-end',
    },
    backdrop: {
        ...StyleSheet.absoluteFillObject,
    },
    sheet: {
        margin: 16,
        borderRadius: 32,
        paddingBottom: 32,
        paddingHorizontal: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.1,
        shadowRadius: 12,
        elevation: 10,
    },
    handle: {
        width: 40,
        height: 4,
        borderRadius: 2,
        alignSelf: 'center',
        marginTop: 12,
        marginBottom: 20,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 24,
    },
    bookIcon: {
        width: 48,
        height: 48,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 16,
    },
    headerText: {
        flex: 1,
    },
    title: {
        fontSize: 18,
        fontWeight: '900',
        letterSpacing: -0.5,
    },
    subtitle: {
        fontSize: 12,
        color: '#6b7280',
        fontWeight: '600',
        marginTop: 2,
    },
    content: {
        gap: 8,
    },
    actionItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
    },
    actionIcon: {
        width: 40,
        height: 40,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 16,
    },
    actionLabel: {
        flex: 1,
        fontSize: 16,
        fontWeight: '700',
    },
    divider: {
        height: 1,
        marginVertical: 12,
        marginHorizontal: -20,
    }
});
