export type SongPresetId =
  | 'happy-birthday-piano'
  | 'golden-hour'
  | 'music-box'
  | 'sunny-celebration'
  | 'custom';

export type AnimationTheme = 'confetti' | 'lanterns' | 'starlight' | 'minimal';

export interface MemorySlide {
  id: string;
  imageUrl: string;
  title: string;
  date: string;
  location: string;
  caption: string;
}

export interface BirthdayMilestone {
  value: string;
  label: string;
}

export interface BirthdayConfig {
  recipientName: string;
  senderName: string;
  birthdayDate: string;
  turningAge: string;
  heroKicker: string;
  heroHeadline: string;
  heroSubtitle: string;
  heroImageUrl: string;
  letterTitle: string;
  letterSalutation: string;
  letterBody: string;
  letterSignOff: string;
  secretWish: string;
  selectedSongId: SongPresetId;
  customSongName: string;
  slideshowIntervalSec: number;
  animationTheme: AnimationTheme;
  milestones: BirthdayMilestone[];
  memories: MemorySlide[];
}

export interface SongPresetInfo {
  id: Exclude<SongPresetId, 'custom'>;
  title: string;
  subtitle: string;
  tempoLabel: string;
  mood: string;
  durationLabel: string;
}

export const SONG_PRESETS: SongPresetInfo[] = [
  {
    id: 'happy-birthday-piano',
    title: 'Happy Birthday (Warm Felt Piano)',
    subtitle: 'Tender jazz-voiced piano arrangement of the classic melody',
    tempoLabel: '76 BPM',
    mood: 'Heartfelt & Intimate',
    durationLabel: 'Looping Suite',
  },
  {
    id: 'golden-hour',
    title: 'Golden Hour Acoustic',
    subtitle: 'Nostalgic warm Rhodes chords and gentle bell arpeggios',
    tempoLabel: '84 BPM',
    mood: 'Warm & Nostalgic',
    durationLabel: 'Looping Suite',
  },
  {
    id: 'music-box',
    title: 'Midnight Music Box',
    subtitle: 'Delicate celesta waltz in 3/4 time with shimmering overtones',
    tempoLabel: '92 BPM',
    mood: 'Dreamy & Whimsical',
    durationLabel: 'Looping Suite',
  },
  {
    id: 'sunny-celebration',
    title: 'Sunny Day Celebration',
    subtitle: 'Bright wooden marimba groove with upbeat chord sparkles',
    tempoLabel: '108 BPM',
    mood: 'Joyful & Lively',
    durationLabel: 'Looping Suite',
  },
];
