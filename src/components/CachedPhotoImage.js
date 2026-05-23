import React, { useEffect, useState } from 'react';
import { Image } from 'react-native';
import { getCachedPhotoUri } from '../utils/photoCache';

export default function CachedPhotoImage({ uri, style, resizeMode = 'cover' }) {
  const [displayUri, setDisplayUri] = useState(uri);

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

  return <Image source={{ uri: displayUri }} style={style} resizeMode={resizeMode} />;
}
