import { requireOptionalNativeModule } from 'expo-modules-core';

const ORIENTATION_LOCK = {
  DEFAULT: 0,
  PORTRAIT_UP: 3,
};

const getScreenOrientationModule = () => {
  try {
    return requireOptionalNativeModule('ExpoScreenOrientation');
  } catch {
    return null;
  }
};

export const lockPortraitOrientation = async () => {
  const ScreenOrientation = getScreenOrientationModule();
  if (!ScreenOrientation?.lockAsync) return;

  await ScreenOrientation.lockAsync(ORIENTATION_LOCK.PORTRAIT_UP);
};

export const unlockScreenOrientation = async () => {
  const ScreenOrientation = getScreenOrientationModule();
  if (!ScreenOrientation?.lockAsync) return;

  await ScreenOrientation.lockAsync(ORIENTATION_LOCK.DEFAULT);
};
