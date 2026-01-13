import { MMKV } from 'react-native-mmkv';
import { StateStorage } from 'zustand/middleware';

// Initialize MMKV with a specific ID, with fallback for development/failures
let storageInstance: MMKV;

try {
    storageInstance = new MMKV({
        id: 'reader-app-storage',
    });
} catch (e) {
    console.error('Failed to initialize MMKV, falling back to dummy storage:', e);
    // Fallback for environments where MMKV JSI bindings might not be available
    storageInstance = {
        set: () => { },
        getString: () => null,
        delete: () => { },
    } as unknown as MMKV;
}

export const storage = storageInstance;

export const mmkvStorage: StateStorage = {
    setItem: (name, value) => {
        return storage.set(name, value);
    },
    getItem: (name) => {
        const value = storage.getString(name);
        return value ?? null;
    },
    removeItem: (name) => {
        return storage.delete(name);
    },
};
