import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware'; // Fixed import: 'zustand/middleware' exports persist and createJSONStorage
import { mmkvStorage } from './storage';

export interface Book {
    id: string;
    uri: string;
    name: string;
    type: 'pdf' | 'epub';
    size?: number;
    lastReadPosition?: number; // Store page number or cfi
}

interface BookState {
    books: Book[];
    addBook: (book: Book) => void;
    removeBook: (id: string) => void;
    updateBookProgress: (id: string, position: number) => void;
    getBook: (id: string) => Book | undefined;
}

export const useBookStore = create<BookState>()(
    persist(
        (set, get) => ({
            books: [],
            addBook: (book) => set((state) => {
                // Avoid duplicates by URI
                if (state.books.some(b => b.uri === book.uri)) return state;
                return { books: [...state.books, book] };
            }),
            removeBook: (id) => set((state) => ({ books: state.books.filter((b) => b.id !== id) })),
            updateBookProgress: (id, position) => set((state) => ({
                books: state.books.map((b) => (b.id === id ? { ...b, lastReadPosition: position } : b)),
            })),
            getBook: (id) => get().books.find((b) => b.id === id),
        }),
        {
            name: 'book-storage',
            storage: createJSONStorage(() => mmkvStorage),
        }
    )
);
