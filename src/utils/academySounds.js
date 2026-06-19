import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';

const SOUND_SOURCES = {
  tap: require('../../assets/sounds/academy-tap.wav'),
  open: require('../../assets/sounds/academy-open.wav'),
  correct: require('../../assets/sounds/academy-correct.wav'),
  wrong: require('../../assets/sounds/academy-wrong.wav'),
  complete: require('../../assets/sounds/academy-complete.wav'),
};

let audioModeReady = false;
const activePlayers = new Set();

const ensureAudioMode = async () => {
  if (audioModeReady) return;

  await setAudioModeAsync({
    allowsRecording: false,
    interruptionMode: 'mixWithOthers',
    playsInSilentMode: true,
    shouldPlayInBackground: false,
    shouldRouteThroughEarpiece: false,
  });

  audioModeReady = true;
};

export const playAcademySound = async (type = 'tap') => {
  const source = SOUND_SOURCES[type] ?? SOUND_SOURCES.tap;

  try {
    await ensureAudioMode();
    const player = createAudioPlayer(source);
    player.volume = type === 'wrong' ? 0.18 : 0.24;
    activePlayers.add(player);
    player.play();

    setTimeout(() => {
      activePlayers.delete(player);
      player.remove();
    }, type === 'complete' ? 900 : 450);
  } catch {
    // Sound is a small enhancement; the lesson flow must never depend on it.
  }
};
