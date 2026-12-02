import * as FileSystem from 'expo-file-system/legacy';
import { NativeModules, Platform } from 'react-native';

interface PdfThumbnailModule {
  renderPageThumbnail: (pdfUri: string, pageNumber: number, destPath: string) => Promise<string>;
}

export async function getPdfPageThumbnail(bookId: string, pdfUri: string, pageNumber: number): Promise<string | null> {
  if (Platform.OS !== 'android') return null;

  const module = NativeModules.PdfCoverModule as PdfThumbnailModule | undefined;
  if (!module?.renderPageThumbnail) {
    throw new Error('PDF page thumbnail rendering is unavailable on this Android build.');
  }

  const cacheDirectory = FileSystem.cacheDirectory;
  if (!cacheDirectory) {
    throw new Error('The app cache directory is unavailable.');
  }

  const thumbnailDirectory = `${cacheDirectory}page-thumbnails/`;
  const directoryInfo = await FileSystem.getInfoAsync(thumbnailDirectory);
  if (!directoryInfo.exists) {
    await FileSystem.makeDirectoryAsync(thumbnailDirectory, { intermediates: true });
  }

  const safeBookId = bookId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const thumbnailPath = `${thumbnailDirectory}${safeBookId}-${pageNumber}.jpg`;
  const thumbnailInfo = await FileSystem.getInfoAsync(thumbnailPath);
  if (thumbnailInfo.exists && 'size' in thumbnailInfo && thumbnailInfo.size > 0) return thumbnailPath;

  return module.renderPageThumbnail(pdfUri, pageNumber, thumbnailPath);
}
