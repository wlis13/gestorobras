import * as FileSystem from 'expo-file-system/legacy';

const PHOTO_CACHE_DIR = `${FileSystem.cacheDirectory}obra-photo-cache`;
const pendingDownloads = new Map();

export const isRemotePhotoUri = (uri) => /^https?:\/\//i.test(String(uri || ''));

const getPhotoExtension = (uri) => {
  const cleanUri = String(uri || '').split('?')[0].split('#')[0];
  const extension = cleanUri.split('.').pop()?.toLowerCase();
  return ['jpg', 'jpeg', 'png', 'webp', 'heic'].includes(extension) ? extension : 'jpg';
};

const hashUri = (uri) => {
  let hash = 0;
  const value = String(uri || '');

  for (let i = 0; i < value.length; i += 1) {
    hash = ((hash << 5) - hash) + value.charCodeAt(i);
    hash |= 0;
  }

  return Math.abs(hash).toString(36);
};

export const getCachedPhotoUri = async (uri) => {
  if (!uri || !isRemotePhotoUri(uri)) return uri;

  await FileSystem.makeDirectoryAsync(PHOTO_CACHE_DIR, { intermediates: true });

  const destination = `${PHOTO_CACHE_DIR}/${hashUri(uri)}.${getPhotoExtension(uri)}`;
  const cachedInfo = await FileSystem.getInfoAsync(destination);

  if (cachedInfo.exists) {
    return destination;
  }

  if (pendingDownloads.has(destination)) {
    return pendingDownloads.get(destination);
  }

  const download = FileSystem.downloadAsync(uri, destination)
    .then((downloaded) => downloaded.uri)
    .finally(() => {
      pendingDownloads.delete(destination);
    });

  pendingDownloads.set(destination, download);
  return download;
};
