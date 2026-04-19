import { Linking, Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';

const PDF_MIME_TYPE = 'application/pdf';
const FLAG_GRANT_READ_URI_PERMISSION = 1;

const normalizeUri = (value) => (value ?? '').trim();

const isFileUri = (value) => /^file:\/\//i.test(value);
const isContentUri = (value) => /^content:\/\//i.test(value);
const isRemoteUri = (value) => /^https?:\/\//i.test(value);

const resolveAndroidPdfUri = async (uri) => {
  if (isFileUri(uri)) {
    return FileSystem.getContentUriAsync(uri);
  }

  return uri;
};

export async function openPdfExternally(uri) {
  const normalizedUri = normalizeUri(uri);

  if (!normalizedUri) {
    throw new Error('PDF URI missing');
  }

  if (Platform.OS !== 'android') {
    await Linking.openURL(normalizedUri);
    return;
  }

  const androidUri = await resolveAndroidPdfUri(normalizedUri);

  try {
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: androidUri,
      type: PDF_MIME_TYPE,
      flags: isContentUri(androidUri) ? FLAG_GRANT_READ_URI_PERMISSION : undefined,
    });
  } catch (error) {
    if (isRemoteUri(normalizedUri)) {
      await Linking.openURL(normalizedUri);
      return;
    }

    throw error;
  }
}
