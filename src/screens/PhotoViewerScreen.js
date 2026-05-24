// src/screens/PhotoViewerScreen.js
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  FlatList,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import CachedPhotoImage from '../components/CachedPhotoImage';
import { formatDate } from '../utils/helpers';
import { precachePhotoUris } from '../utils/photoCache';
import { lockPortraitOrientation, unlockScreenOrientation } from '../utils/screenOrientation';

const CAT_COLOR = { Antes: '#E91E63', Durante: '#2196F3', Depois: '#4CAF50' };

export default function PhotoViewerScreen({ route, navigation }) {
  const { width, height } = useWindowDimensions();
  const listRef = useRef(null);
  const photos = Array.isArray(route.params?.photos) ? route.params.photos : [];
  const initialIndex = Math.min(
    Math.max(Number(route.params?.initialIndex) || 0, 0),
    Math.max(photos.length - 1, 0)
  );
  const [currentIndex, setCurrentIndex] = useState(initialIndex);

  const closeViewer = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  useFocusEffect(
    useCallback(() => {
      unlockScreenOrientation()
        .catch((error) => {
          console.warn('[PhotoViewer] Nao foi possivel liberar rotacao:', error?.message);
        });

      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        closeViewer();
        return true;
      });

      return () => {
        subscription.remove();
        lockPortraitOrientation()
          .catch((error) => {
            console.warn('[PhotoViewer] Nao foi possivel voltar ao retrato:', error?.message);
          });
      };
    }, [closeViewer])
  );

  const getItemLayout = useCallback(
    (_, index) => ({
      length: width,
      offset: width * index,
      index,
    }),
    [width]
  );

  const handleScrollToIndexFailed = useCallback(({ index }) => {
    requestAnimationFrame(() => {
      listRef.current?.scrollToIndex({
        index,
        animated: false,
      });
    });
  }, []);

  useEffect(() => {
    requestAnimationFrame(() => {
      listRef.current?.scrollToIndex({
        index: currentIndex,
        animated: false,
      });
    });
  }, [currentIndex, width]);

  useEffect(() => {
    const nextUris = [
      photos[currentIndex - 1]?.uri,
      photos[currentIndex + 1]?.uri,
    ].filter(Boolean);

    precachePhotoUris(nextUris, 2).catch(() => {});
  }, [currentIndex, photos]);

  const handleMomentumScrollEnd = useCallback((event) => {
    const offsetX = event.nativeEvent.contentOffset.x;
    setCurrentIndex(Math.round(offsetX / width));
  }, [width]);

  const renderPhoto = useCallback(
    ({ item }) => (
      <View style={[styles.slide, { width, height }]}>
        <CachedPhotoImage uri={item.uri} style={styles.image} resizeMode="contain" />
        <View style={styles.meta}>
          <View style={[styles.badge, { backgroundColor: CAT_COLOR[item.category] ?? '#666' }]}>
            <Text style={styles.badgeText}>{item.category}</Text>
          </View>
          <Text style={styles.date}>{formatDate(item.date)}</Text>
        </View>
      </View>
    ),
    [height, width]
  );

  return (
    <View style={styles.container}>
      <StatusBar hidden backgroundColor="#000000" barStyle="light-content" />
      <FlatList
        ref={listRef}
        data={photos}
        keyExtractor={(item, index) => item.id ?? `${item.uri}-${index}`}
        horizontal
        pagingEnabled
        initialScrollIndex={initialIndex}
        getItemLayout={getItemLayout}
        onScrollToIndexFailed={handleScrollToIndexFailed}
        onMomentumScrollEnd={handleMomentumScrollEnd}
        renderItem={renderPhoto}
        showsHorizontalScrollIndicator={false}
        windowSize={3}
        initialNumToRender={1}
        maxToRenderPerBatch={2}
        removeClippedSubviews
      />
      <TouchableOpacity
        style={styles.closeButton}
        onPress={closeViewer}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
      >
        <Ionicons name="close" size={30} color="#fff" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  slide: {
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  closeButton: {
    position: 'absolute',
    top: 48,
    right: 18,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  meta: {
    position: 'absolute',
    bottom: 28,
    left: 20,
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  badgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
  },
  date: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 13,
    fontWeight: '500',
  },
});
