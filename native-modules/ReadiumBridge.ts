import { NativeEventEmitter, NativeModules } from 'react-native';

const { ReadiumModule } = NativeModules as any;

export const isReadiumNativeAvailable = Boolean(ReadiumModule);

export type ReadiumEvent =
  | { type: 'location'; cfi: string; progress: number; page?: number; total?: number }
  | { type: 'totalPages'; total: number }
  | { type: 'navigationTimeout' }
  | { type: 'error'; message: string };

const emitter = ReadiumModule ? new NativeEventEmitter(ReadiumModule) : null;

export function addReadiumListener(listener: (ev: ReadiumEvent) => void) {
  if (!emitter) return () => {};
  const sub = emitter.addListener('ReadiumEvent', (payload: any) => {
    listener(payload as ReadiumEvent);
  });
  return () => sub.remove();
}

export async function openBook(uri: string, options?: any) {
  if (!ReadiumModule) throw new Error('Readium native module not available');
  return ReadiumModule.open(uri, options);
}

export async function closeBook() {
  if (!ReadiumModule) return;
  return ReadiumModule.close();
}

export async function requestStatus() {
  if (!ReadiumModule) return;
  return ReadiumModule.requestStatus();
}

export async function nextPage() {
  if (!ReadiumModule) return;
  return ReadiumModule.nextPage();
}

export async function prevPage() {
  if (!ReadiumModule) return;
  return ReadiumModule.prevPage();
}

export default {
  isReadiumNativeAvailable,
  addReadiumListener,
  openBook,
  closeBook,
  requestStatus,
  nextPage,
  prevPage,
};
