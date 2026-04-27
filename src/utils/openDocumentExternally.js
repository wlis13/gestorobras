import { Linking, Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';

const FLAG_GRANT_READ_URI_PERMISSION = 1;
const DEFAULT_MIME_TYPE = 'application/octet-stream';
const VIEWER_CACHE_DIR = `${FileSystem.cacheDirectory}document-viewer`;

const normalizeUri = (value) => (value ?? '').trim();
const isFileUri = (value) => /^file:\/\//i.test(value);
const isContentUri = (value) => /^content:\/\//i.test(value);
const isRemoteUri = (value) => /^https?:\/\//i.test(value);

const getFileNameFromUri = (uri) => {
  const withoutQuery = uri.split('?')[0];
  const fileName = decodeURIComponent(withoutQuery.split('/').pop() || '');
  return fileName.replace(/[\\/:*?"<>|]+/g, '-') || `document-${Date.now()}`;
};

const copyFileForViewing = async (uri) => {
  await FileSystem.makeDirectoryAsync(VIEWER_CACHE_DIR, { intermediates: true });

  const fileName = getFileNameFromUri(uri);
  const destination = `${VIEWER_CACHE_DIR}/${Date.now()}-${fileName}`;
  await FileSystem.copyAsync({ from: uri, to: destination });
  return destination;
};

const resolveAndroidUri = async (uri) => {
  if (isFileUri(uri)) {
    const viewableUri = await copyFileForViewing(uri);
    return FileSystem.getContentUriAsync(viewableUri);
  }

  return uri;
};

export async function openDocumentExternally(uri, mimeType = DEFAULT_MIME_TYPE) {
  const normalizedUri = normalizeUri(uri);

  if (!normalizedUri) {
    throw new Error('Documento nao disponivel.');
  }

  if (isRemoteUri(normalizedUri) || Platform.OS !== 'android') {
    await Linking.openURL(normalizedUri);
    return;
  }

  const androidUri = await resolveAndroidUri(normalizedUri);

  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: androidUri,
    type: mimeType || DEFAULT_MIME_TYPE,
    flags: isContentUri(androidUri) ? FLAG_GRANT_READ_URI_PERMISSION : undefined,
  });
}
