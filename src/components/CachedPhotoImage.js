import React, { useEffect, useState } from 'react';
import { Image as NativeImage } from 'react-native';
import { getCachedPhotoUri } from '../utils/photoCache';

const loadExpoImage = () => {
  try {
    return require('expo-image').Image;
  } catch (error) {
    console.warn('[CachedPhotoImage] ExpoImage indisponivel:', error?.message);
    return null;
  }
};

export default function CachedPhotoImage({ uri, style, resizeMode = 'cover' }) {
  const [displayUri, setDisplayUri] = useState(uri);
  const [ExpoImage] = useState(loadExpoImage);

  useEffect(() => {
    let active = true;

    setDisplayUri(uri);
    getCachedPhotoUri(uri)
      .then((cachedUri) => {
        if (active && cachedUri) setDisplayUri(cachedUri);
      })
      .catch(() => {
        if (active) setDisplayUri(uri);
      });

    return () => {
      active = false;
    };
  }, [uri]);

  if (ExpoImage) {
    return (
      <ExpoImage
        source={displayUri ? { uri: displayUri } : null}
        style={style}
        contentFit={resizeMode}
        cachePolicy="memory-disk"
        recyclingKey={displayUri}
        transition={120}
      />
    );
  }

  return <NativeImage source={displayUri ? { uri: displayUri } : null} style={style} resizeMode={resizeMode} />;
}
