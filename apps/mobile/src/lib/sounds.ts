import { type AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';

const SOURCES = {
  online: require('../../assets/sounds/online.wav'),
  request: require('../../assets/sounds/request.wav'),
  accepted: require('../../assets/sounds/accepted.wav'),
};

export type SoundName = keyof typeof SOURCES;

const players: Partial<Record<SoundName, AudioPlayer>> = {};
let modeReady: Promise<void> | null = null;

// Las alertas suenan aunque el iPhone esté en silencio y bajan el volumen de la música mientras tanto.
function prepare(name: SoundName) {
  modeReady ??= setAudioModeAsync({
    playsInSilentMode: true,
    interruptionMode: 'duckOthers',
  }).catch(() => undefined);
  players[name] ??= createAudioPlayer(SOURCES[name]);
  return players[name];
}

export async function playSound(name: SoundName, { loop = false } = {}) {
  try {
    const player = prepare(name);
    await modeReady;
    player.loop = loop;
    await player.seekTo(0);
    player.play();
  } catch {
    // Un sonido que no se reproduce no debe romper el flujo del viaje.
  }
}

export function stopSound(name: SoundName) {
  const player = players[name];
  if (!player) return;
  player.loop = false;
  player.pause();
}
