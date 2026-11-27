import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware'; // Fixed import: 'zustand/middleware' exports persist and createJSONStorage
import { storage } from './storage';

export interface Book {
    id: string;
    uri: string;
    name: string;
    type: 'pdf' | 'epub';
    size?: number;
    lastReadPosition?: number; // Store page number for PDF
    lastReadCfi?: string;      // Added for EPUB CFI tracking
    totalPageCount?: number;   
    tags?: string[];           // Added for collections
}

interface BookState {
    books: Book[];
    addBook: (book: Book) => void;
    removeBook: (id: string) => void;
    updateBookProgress: (id: string, position: number, totalPages?: number, cfi?: string) => void;
    updateBookTags: (id: string, tags: string[]) => void; // Added action
    getBook: (id: string) => Book | undefined;
}


export const useBookStore = create<BookState>()(
    persist(
        (set, get) => ({
            books: [],
            addBook: (book) => set((state) => {
                // Improved duplicate check: check name and size if URI is dynamic
                if (state.books.some(b => b.name === book.name && b.size === book.size)) {
                    return state;
                }
                return { books: [book, ...state.books] }; // Put new books at the top
            }),
            removeBook: (id) => set((state) => ({ books: state.books.filter((b) => b.id !== id) })),
            updateBookProgress: (id, position, totalPages, cfi) => set((state) => ({
                books: state.books.map((b) => 
                    b.id === id 
                        ? { ...b, lastReadPosition: position, totalPageCount: totalPages ?? b.totalPageCount, lastReadCfi: cfi ?? b.lastReadCfi } 
                        : b
                ),
            })),
            updateBookTags: (id, tags) => set((state) => ({
                books: state.books.map((b) => (b.id === id ? { ...b, tags } : b)),
            })),
            getBook: (id) => get().books.find((b) => b.id === id),
        }),

        {
            name: 'book-storage',
            storage: createJSONStorage(() => storage),
        }
    )
);

