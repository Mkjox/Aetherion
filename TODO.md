## Completed

- [x] Fix broken EPUB paging and viewport resize handling
- [x] Fix dark theme background outside the page on tablets/larger screens
- [x] Extract and display real book cover photos (EPUB & PDF) instead of first-letter placeholders
- [x] Support swiping left and right to turn pages (EPUB & PDF)
- [x] Show reading percentage at the bottom when tapping the middle of the screen
- [x] Show settings menu button at the top when tapping the middle of the screen

## Navigation

- [x] Table of Contents (TOC) drawer for EPUB
- [ ] PDF outline drawer (requires outline support/native PDF metadata API)
- [x] Draggable page / progress scrubber in the bottom reader HUD
- [x] In-book text search (search words/phrases inside EPUB books)

## Reading Comfort

- [x] Implement PDF Night Mode and PDF margin cropping
- [x] EPUB typography controls: line height, side margins, text alignment, and quick Sepia toggle
- [x] Keep screen awake toggle while reading (`expo-keep-awake`)

## Study & Retention

- [x] Bookmarks (add/remove bookmark on current page/CFI and jump to saved bookmarks)
- [ ] Highlights & notes for EPUB (long-press text to highlight and review notes)

## Library & Polish

- [x] Library sorting (Last Read, Recently Added, Title) and EPUB author metadata extraction
- [x] Export/import reading progress, bookmarks, and tags as JSON

##

- [x] When the user touches the screen twice, it should make it full screen

- [x] When the user changes the page while it's still zoomed, it should reset the zoom

- [x] In main menu there should be a way to add categories (besides the default "all", "reading", "finished"), and a way to manage categories

- [x] Add sorting for file extension option

- [x] Add a disabled-by-default page slider navigation option in the reader HUD

- [x] Add an optional page thumbnail preview while dragging the reader slider
