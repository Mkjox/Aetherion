# Aetherion

Aetherion is a React Native reading app built with Expo for managing and reading PDF and EPUB books on mobile devices.

## What it does

- Import books from your device storage or pick files directly from the system picker
- Scan local storage for PDF files and import them into the app library
- Read PDFs and EPUBs in a dedicated reader experience
- Track reading progress and resume books from where you left off
- Organize books with tags such as Reading and Finished
- Switch between light and dark reading experiences and adjust PDF display settings

## Notes

- On Android, granting storage access can improve PDF scanning and importing from device folders.
- The app stores imported books locally within the app’s document directory for a smoother reading experience.
- The app is completely local: books, reading progress, and settings are kept on the device and are not synced to a cloud service.

## Project highlights

- Built with Expo Router and React Native
- Uses Zustand for local app state
- Includes a custom EPUB viewer and PDF reader experience
