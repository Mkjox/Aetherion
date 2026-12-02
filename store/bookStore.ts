import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware'; // Fixed import: 'zustand/middleware' exports persist and createJSONStorage
import { storage } from './storage';

export interface Bookmark {
    id: string;
    label: string;
    position: number;
    cfi?: string;
    percentage: number;
    createdAt: number;
}

export interface Book {
    id: string;
    uri: string;
    name: string;
    author?: string;
    type: 'pdf' | 'epub';
    size?: number;
    lastReadPosition?: number; // Store page number for PDF
    lastReadCfi?: string;      // Added for EPUB CFI tracking
    lastReadAt?: number;
    totalPageCount?: number;   
    coverUri?: string;         // Local file URI for extracted book cover
    bookmarks?: Bookmark[];
    tags?: string[];           // Added for collections
}

export interface ReadingBackupBook {
    id: string;
    name: string;
    type: Book['type'];
    size?: number;
    author?: string;
    tags?: string[];
    lastReadPosition?: number;
    lastReadCfi?: string;
    lastReadAt?: number;
    totalPageCount?: number;
    bookmarks?: Bookmark[];
}

interface BookState {
    books: Book[];
    addBook: (book: Book) => void;
    removeBook: (id: string) => void;
    updateBookProgress: (id: string, position: number, totalPages?: number, cfi?: string) => void;
    updateBookCover: (id: string, coverUri: string) => void;
    updateBookMetadata: (id: string, meta: { coverUri?: string; author?: string }) => void;
    addBookmark: (id: string, bookmark: Bookmark) => void;
    removeBookmark: (id: string, bookmarkId: string) => void;
    updateBookTags: (id: string, tags: string[]) => void; // Added action
    mergeReadingBackup: (entries: ReadingBackupBook[]) => { updated: number; unmatched: string[] };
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
                        ? { ...b, lastReadPosition: position, totalPageCount: totalPages ?? b.totalPageCount, lastReadCfi: cfi ?? b.lastReadCfi, lastReadAt: Date.now() } 
                        : b
                ),
            })),
            updateBookTags: (id, tags) => set((state) => ({
                books: state.books.map((b) => (b.id === id ? { ...b, tags } : b)),
            })),
            mergeReadingBackup: (entries) => {
                let updated = 0;
                let matchedIds = new Set<string>();
                set((state) => {
                    matchedIds = new Set<string>();
                    const books = state.books.map((book) => {
                        const entry = entries.find((candidate) =>
                            !matchedIds.has(candidate.id) &&
                            candidate.id === book.id
                        ) ?? entries.find((candidate) =>
                            !matchedIds.has(candidate.id) &&
                            candidate.type === book.type &&
                            candidate.name.trim().toLocaleLowerCase() === book.name.trim().toLocaleLowerCase() &&
                            (candidate.size === undefined || candidate.size === book.size)
                        );

                        if (!entry) {
                            return book;
                        }

                        matchedIds.add(entry.id);
                        updated += 1;
                        return {
                            ...book,
                            author: entry.author ?? book.author,
                            tags: entry.tags ?? book.tags,
                            lastReadPosition: entry.lastReadPosition ?? book.lastReadPosition,
                            lastReadCfi: entry.lastReadCfi ?? book.lastReadCfi,
                            lastReadAt: entry.lastReadAt ?? book.lastReadAt,
                            totalPageCount: entry.totalPageCount ?? book.totalPageCount,
                            bookmarks: entry.bookmarks ?? book.bookmarks,
                        };
                    });
                    return { books };
                });
                const unmatched = entries
                    .filter((entry) => !matchedIds.has(entry.id))
                    .map((entry) => entry.name);
                return { updated, unmatched };
            },
            updateBookCover: (id, coverUri) => set((state) => ({
                books: state.books.map((b) => (b.id === id ? { ...b, coverUri } : b)),
            })),
            updateBookMetadata: (id, meta) => set((state) => ({
                books: state.books.map((b) => (b.id === id ? { ...b, ...meta } : b)),
            })),
            addBookmark: (id, bookmark) => set((state) => ({
                books: state.books.map((b) =>
                    b.id === id ? { ...b, bookmarks: [bookmark, ...(b.bookmarks || [])] } : b
                ),
            })),
            removeBookmark: (id, bookmarkId) => set((state) => ({
                books: state.books.map((b) =>
                    b.id === id ? { ...b, bookmarks: (b.bookmarks || []).filter((bm) => bm.id !== bookmarkId) } : b
                ),
            })),
            getBook: (id) => get().books.find((b) => b.id === id),
        }),

        {
            name: 'book-storage',
            storage: createJSONStorage(() => storage),
        }
    )
);

