export enum VoiceName {
  Puck = 'Puck',
  Charon = 'Charon',
  Kore = 'Kore',
  Fenrir = 'Fenrir',
  Zephyr = 'Zephyr',
  Aoede = 'Aoede',
  Hestia = 'Hestia',
  Leto = 'Leto',
  Arcas = 'Arcas',
}

export interface AudioState {
  isPlaying: boolean;
  duration: number;
  currentTime: number;
  buffer: AudioBuffer | null;
}

export interface GeneratedAudio {
  id: string;
  blob: Blob; // Stored as blob for download if needed, though we play from buffer
  buffer: AudioBuffer;
  text: string;
  voice: VoiceName;
  timestamp: number;
}