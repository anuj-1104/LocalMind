/**
 * File selection service (document picker) + copy to app storage.
 * Mirrors Android FilesFragment: picker restricted to PDF/DOCX/PPTX/TXT/CSV,
 * then copied into internal `uploads/` dir before upload.
 */
import DocumentPicker from 'react-native-document-picker';
import { Platform, PermissionsAndroid } from 'react-native';
import RNFS from 'react-native-fs';
import { ChunkRepository } from './localDb';
import { indexFileOffline, type OfflineIndexResult } from './offlineIngestion';

export interface PickedDocument {
  name: string;
  size: number;
  uri: string;
  type?: string;
  /** Local path copied into app storage (used for upload + persistence). */
  localPath: string;
}

/** Returns a normalized file extension given a mime type / name. */
export function extensionFromName(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : '';
}

export async function pickDocuments(): Promise<PickedDocument[]> {
  try {
    const res = await DocumentPicker.pick({
      type: [
        DocumentPicker.types.pdf,
        DocumentPicker.types.docx,
        DocumentPicker.types.ppt,
        'text/plain',
        'text/csv',
      ],
      allowMultiSelection: false,
      copyTo: 'cachesDirectory',
    });
    return res.map(doc => ({
      name: doc.name ?? 'document',
      size: doc.size ?? 0,
      uri: doc.fileCopyUri || doc.uri,
      type: doc.type ?? undefined,
      localPath: doc.fileCopyUri ?? doc.uri,
    }));
  } catch (err) {
    if (DocumentPicker.isCancel(err)) {
      return [];
    }
    throw err;
  }
}

/** Copies a picked document into a stable internal location. */
export async function copyToUploads(picked: PickedDocument): Promise<PickedDocument> {
  const dir = `${RNFS.DocumentDirectoryPath}/uploads`;
  try {
    await RNFS.mkdir(dir);
    const safeName = `file_${Date.now()}_${picked.name.replace(/[^\w.\-]+/g, '_')}`;
    const dest = `${dir}/${safeName}`;
    const src = picked.localPath || picked.uri;
    const cleanSrc = src.startsWith('file://') ? src.replace('file://', '') : src;
    const cleanDest = dest.startsWith('file://') ? dest.replace('file://', '') : dest;
    await RNFS.copyFile(cleanSrc, cleanDest);
    return { ...picked, localPath: dest };
  } catch {
    // If copying fails, fallback safely to localPath directly
    return { ...picked, localPath: picked.localPath || picked.uri };
  }
}

export async function deleteLocalFile(uri: string): Promise<void> {
  try {
    const exists = await RNFS.exists(uri);
    if (exists) await RNFS.unlink(uri);
  } catch {
    /* ignore */
  }
}

/** Platform-level storage permission helper (Android 13+ uses the picker, so READ is not required). */
export async function ensureFilePermission(): Promise<boolean> {
  if (Platform.OS === 'android' && Number(Platform.Version) < 33) {
    try {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE,
      );
      return granted === PermissionsAndroid.RESULTS.GRANTED;
    } catch {
      return true;
    }
  }
  return true;
}

/** Extensions that can be chunked on-device with a plain UTF-8 read. */
export const TEXT_CHUNK_EXTENSIONS = new Set(['txt', 'csv', 'md', 'json', 'log', 'srt']);

/**
 * Reads a plain-text file and stores overlapping 400-char chunks in the mobile
 * chunk store so the offline RAG engine can retrieve them. Returns chunk count.
 * Idempotent per fileId (only call once per file — inserts append).
 */
export async function buildLocalChunks(
  fileId: number,
  filePath: string,
  userId: number,
): Promise<number> {
  try {
    if (!(await RNFS.exists(filePath))) return 0;
    const content = await RNFS.readFile(filePath, 'utf8');
    if (!content || !content.trim().length) return 0;
    const chunkSize = 400;
    const overlap = 50;
    const rows: Array<{
      fileId: number;
      userId: number;
      chunkIndex: number;
      content: string;
      pageNumber: number;
    }> = [];
    let idx = 0;
    for (let i = 0; i < content.length; i += chunkSize - overlap) {
      const part = content.slice(i, i + chunkSize);
      if (!part.trim().length) continue;
      rows.push({
        fileId,
        userId,
        chunkIndex: idx,
        content: part,
        pageNumber: Math.floor(idx / 3) + 1,
      });
      idx++;
    }
    if (rows.length === 0) return 0;
    await ChunkRepository.insertChunks(rows);
    return rows.length;
  } catch {
    return 0;
  }
}

/**
 * Indexes ANY supported file (PDF, DOCX, TXT, CSV, MD, …) on-device so offline
 * RAG can retrieve it. Wraps the full parse → chunk → store pipeline.
 * Returns the number of chunks stored.
 */
export async function indexFileLocally(
  fileId: number,
  filePath: string,
  fileName: string,
  userId: number,
): Promise<OfflineIndexResult> {
  return indexFileOffline(fileId, filePath, fileName, userId);
}
