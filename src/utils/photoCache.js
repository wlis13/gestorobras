import * as FileSystem from 'expo-file-system/legacy';

const PHOTO_CACHE_DIR = `${FileSystem.cacheDirectory}obra-photo-cache`;
const pendingDownloads = new Map();
const DEFAULT_PRECACHE_LIMIT = 3;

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

export const precachePhotoUris = async (uris = [], limit = DEFAULT_PRECACHE_LIMIT) => {
  const remoteUris = Array.from(new Set(uris.filter(isRemotePhotoUri)));
  if (!remoteUris.length) return [];

  const results = [];
  let nextIndex = 0;
  const workerCount = Math.min(Math.max(limit, 1), remoteUris.length);

  const runWorker = async () => {
    while (nextIndex < remoteUris.length) {
      const uri = remoteUris[nextIndex];
      nextIndex += 1;

      try {
        results.push(await getCachedPhotoUri(uri));
      } catch (error) {
        console.warn('[photoCache] Nao foi possivel pre-carregar foto:', error?.message);
      }
    }
  };

  await Promise.all(Array.from({ length: workerCount }, runWorker));
  return results;
};
