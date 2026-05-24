import { isRemotePhotoUri } from './photoCache';

const ORIGINAL_MAX_WIDTH = 1920;
const THUMBNAIL_MAX_WIDTH = 420;

const canManipulateUri = (uri) =>
  typeof uri === 'string' &&
  uri.length > 0 &&
  !isRemotePhotoUri(uri);

const resizeToWidth = (width) => [{ resize: { width } }];

const loadImageManipulator = () => {
  try {
    return require('expo-image-manipulator');
  } catch (error) {
    console.warn('[photoProcessing] ExpoImageManipulator indisponivel:', error?.message);
    return null;
  }
};

export const optimizePhotoForUpload = async (uri) => {
  if (!canManipulateUri(uri)) return uri;

  try {
    const ImageManipulator = loadImageManipulator();
    if (!ImageManipulator?.manipulateAsync) return uri;

    const result = await ImageManipulator.manipulateAsync(
      uri,
      resizeToWidth(ORIGINAL_MAX_WIDTH),
      {
        compress: 0.78,
        format: ImageManipulator.SaveFormat.JPEG,
      }
    );
    return result.uri || uri;
  } catch (error) {
    console.warn('[photoProcessing] Nao foi possivel otimizar a foto:', error?.message);
    return uri;
  }
};

export const createPhotoThumbnail = async (uri) => {
  if (!canManipulateUri(uri)) return null;

  try {
    const ImageManipulator = loadImageManipulator();
    if (!ImageManipulator?.manipulateAsync) return null;

    const result = await ImageManipulator.manipulateAsync(
      uri,
      resizeToWidth(THUMBNAIL_MAX_WIDTH),
      {
        compress: 0.68,
        format: ImageManipulator.SaveFormat.JPEG,
      }
    );
    return result.uri || null;
  } catch (error) {
    console.warn('[photoProcessing] Nao foi possivel criar thumbnail:', error?.message);
    return null;
  }
};

export const preparePhotoForSave = async (uri) => {
  const optimizedUri = await optimizePhotoForUpload(uri);
  const thumbnailUri = await createPhotoThumbnail(uri);

  return {
    uri: optimizedUri || uri,
    thumbnailUri,
  };
};
