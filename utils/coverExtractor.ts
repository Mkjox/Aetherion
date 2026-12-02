import * as FileSystem from 'expo-file-system/legacy';
import JSZip from 'jszip';
import { NativeModules, Platform } from 'react-native';

const COVERS_DIR = `${FileSystem.documentDirectory}covers/`;

async function ensureCoversDir() {
  const info = await FileSystem.getInfoAsync(COVERS_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(COVERS_DIR, { intermediates: true });
  }
}

function resolveRelativePath(baseFile: string, relative: string): string {
  const cleanRel = decodeURIComponent(relative).replace(/^\/+/, '');
  const baseDir = baseFile.includes('/') ? baseFile.slice(0, baseFile.lastIndexOf('/') + 1) : '';
  const combined = `${baseDir}${cleanRel}`;
  const parts: string[] = [];
  for (const seg of combined.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      parts.pop();
    } else {
      parts.push(seg);
    }
  }
  return parts.join('/');
}

function parseEpubAuthor(opfXml: string): string | null {
  const creatorMatch = opfXml.match(/<dc:creator\b[^>]*>([^<]+)<\/dc:creator>/i);
  if (!creatorMatch?.[1]) return null;
  return creatorMatch[1].replace(/\s+/g, ' ').trim() || null;
}

async function extractEpubMetadata(bookId: string, epubUri: string): Promise<{ coverUri: string | null; author: string | null }> {
  const base64 = await FileSystem.readAsStringAsync(epubUri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  const zip = await JSZip.loadAsync(base64, { base64: true });

  const containerFile = zip.file('META-INF/container.xml');
  if (!containerFile) return { coverUri: null, author: null };
  const containerXml = await containerFile.async('string');
  const rootfileMatch = containerXml.match(/full-path\s*=\s*["']([^"']+)["']/i);
  if (!rootfileMatch) return { coverUri: null, author: null };

  const opfPath = rootfileMatch[1];
  const opfFile = zip.file(opfPath);
  if (!opfFile) return { coverUri: null, author: null };
  const opfXml = await opfFile.async('string');
  const author = parseEpubAuthor(opfXml);

  // Parse manifest items
  const itemTags = opfXml.match(/<item\b[^>]*>/gi) || [];
  const manifestItems = itemTags.map((tag) => {
    const id = tag.match(/\bid\s*=\s*["']([^"']+)["']/i)?.[1] || '';
    const href = tag.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1] || '';
    const mediaType = tag.match(/\bmedia-type\s*=\s*["']([^"']+)["']/i)?.[1] || '';
    const properties = tag.match(/\bproperties\s*=\s*["']([^"']+)["']/i)?.[1] || '';
    return { id, href, mediaType, properties };
  });

  // 1. EPUB 3 cover-image property
  let coverItem = manifestItems.find(
    (item) => item.properties.split(/\s+/).includes('cover-image') && item.mediaType.startsWith('image/')
  );

  // 2. EPUB 2 <meta name="cover" content="..." />
  if (!coverItem) {
    const metaMatch =
      opfXml.match(/<meta\b[^>]*name\s*=\s*["']cover["'][^>]*content\s*=\s*["']([^"']+)["'][^>]*>/i) ||
      opfXml.match(/<meta\b[^>]*content\s*=\s*["']([^"']+)["'][^>]*name\s*=\s*["']cover["'][^>]*>/i);
    if (metaMatch) {
      const coverId = metaMatch[1];
      coverItem = manifestItems.find((item) => item.id === coverId && item.mediaType.startsWith('image/'));
    }
  }

  // 3. Fallback: any image item whose id or href mentions "cover"
  if (!coverItem) {
    coverItem = manifestItems.find(
      (item) =>
        item.mediaType.startsWith('image/') &&
        (/cover/i.test(item.id) || /cover/i.test(item.href))
    );
  }

  if (!coverItem || !coverItem.href) return { coverUri: null, author };

  const resolvedPath = resolveRelativePath(opfPath, coverItem.href);
  const imageEntry =
    zip.file(resolvedPath) ||
    zip.file(Object.keys(zip.files).find((k) => k.toLowerCase() === resolvedPath.toLowerCase()) || '');
  if (!imageEntry) return { coverUri: null, author };

  const imgBase64 = await imageEntry.async('base64');
  const ext = coverItem.mediaType.includes('png') ? 'png' : 'jpg';
  await ensureCoversDir();
  const destPath = `${COVERS_DIR}${bookId}.${ext}`;
  await FileSystem.writeAsStringAsync(destPath, imgBase64, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return { coverUri: destPath, author };
}

async function extractPdfCover(bookId: string, pdfUri: string): Promise<string | null> {
  if (Platform.OS !== 'android') return null;
  const pdfCoverModule = (NativeModules as any).PdfCoverModule;
  if (!pdfCoverModule?.extractCover) return null;

  await ensureCoversDir();
  const destPath = `${COVERS_DIR}${bookId}.jpg`;
  const result = await pdfCoverModule.extractCover(pdfUri, destPath);
  return typeof result === 'string' && result.length > 0 ? result : null;
}

/**
 * Extracts cover image and author metadata (for EPUB) for an EPUB or PDF book.
 */
export async function extractBookMetadata(book: {
  id: string;
  uri: string;
  type: 'pdf' | 'epub';
}): Promise<{ coverUri: string | null; author: string | null }> {
  try {
    if (book.type === 'epub') {
      return await extractEpubMetadata(book.id, book.uri);
    }
    const coverUri = await extractPdfCover(book.id, book.uri);
    return { coverUri, author: null };
  } catch (err) {
    console.warn(`Metadata extraction failed for ${book.id}:`, err);
    return { coverUri: null, author: null };
  }
}

export async function extractBookCover(book: {
  id: string;
  uri: string;
  type: 'pdf' | 'epub';
}): Promise<string | null> {
  const { coverUri } = await extractBookMetadata(book);
  return coverUri;
}
