import heroBirthdayToast from '../assets/images/hero_birthday_toast_1798419401059.jpg';
import memoryCoastalRoadtrip from '../assets/images/memory_coastal_roadtrip_1798419402357.jpg';
import memoryCoffeeMorning from '../assets/images/memory_coffee_morning_1798419404303.jpg';
import memoryConcertNight from '../assets/images/memory_concert_night_1798419403581.jpg';
import memoryMountainHike from '../assets/images/memory_mountain_hike_1798419405388.jpg';
import memoryRooftopDinner from '../assets/images/memory_rooftop_dinner_1798419406449.jpg';
import { BirthdayConfig } from '../types/birthday';

const STORAGE_KEY = 'keepsake_birthday_config_v1';

export const DEFAULT_BIRTHDAY_CONFIG: BirthdayConfig = {
  recipientName: 'Maya',
  senderName: 'Alex',
  birthdayDate: 'October 14',
  turningAge: '28',
  heroKicker: 'A Birthday Keepsake · Celebrating Another Year',
  heroHeadline: 'Happy Birthday, Maya — here is to every laugh and mile ahead.',
  heroSubtitle:
    'I put together a small corner of the internet with a few of our favorite memories, a song for the afternoon, and a letter I wanted you to keep.',
  heroImageUrl: heroBirthdayToast,
  letterTitle: 'A Note for Your New Year',
  letterSalutation: 'Dearest Maya,',
  letterBody: `Another trip around the sun, and somehow you keep making every room you walk into warmer, funnier, and infinitely easier to breathe in.

Looking back through these photos while putting this page together reminded me how lucky I am to have a friend who turns ordinary Tuesday coffees into two-hour conversations and spontaneous detours into stories we still tell years later.

Thank you for showing up with your whole heart, for always knowing the exact song to play on a long drive, and for cheering the loudest whenever life gets big or uncertain.

Here is to slow mornings, unforgettable adventures, and everything this next chapter holds for you. Never stop being unapologetically yourself.`,
  letterSignOff: 'Always in your corner,',
  secretWish:
    'P.S. Dinner at your favorite corner bistro is completely on me this weekend — pick the night, and bring your biggest appetite for dessert.',
  selectedSongId: 'happy-birthday-piano',
  customSongName: '',
  slideshowIntervalSec: 7,
  animationTheme: 'lanterns',
  milestones: [
    { value: '7+', label: 'Years of Friendship' },
    { value: '14', label: 'Cities & Detours' },
    { value: '240+', label: 'Sunday Coffees Shared' },
    { value: '∞', label: 'Inside Jokes Kept' },
  ],
  memories: [
    {
      id: 'mem-1',
      imageUrl: memoryCoastalRoadtrip,
      title: 'Highway One at Golden Hour',
      date: 'August 2024',
      location: 'Big Sur Coast',
      caption:
        'We missed the early turnoff, found this overlook five minutes before sunset, and sang through the entire road-trip playlist with the windows down.',
    },
    {
      id: 'mem-2',
      imageUrl: memoryCoffeeMorning,
      title: 'Slow Sunday Espresso & Croissants',
      date: 'November 2024',
      location: 'Alder Street Cafe',
      caption:
        'Our unofficial weekend headquarters. Two stoneware mugs, half a dozen big plans sketched on paper napkins, and zero rush to be anywhere else.',
    },
    {
      id: 'mem-3',
      imageUrl: memoryConcertNight,
      title: 'Encore Under the String Lights',
      date: 'July 2024',
      location: 'Meadow Amphitheater',
      caption:
        'Still convinced this was the best live show of the summer. Warm air, acoustic violins, and laughing so hard on the walk back to the car.',
    },
    {
      id: 'mem-4',
      imageUrl: memoryMountainHike,
      title: 'Above the Clouds at Sunrise',
      date: 'May 2025',
      location: 'Alpine Ridge Trail',
      caption:
        'We complained the entire 5:30 AM climb, then stood completely speechless when the mist parted over the wildflowers and valley.',
    },
    {
      id: 'mem-5',
      imageUrl: memoryRooftopDinner,
      title: 'Candlelit Toast Over the City',
      date: 'September 2025',
      location: 'Terrazza Rooftop',
      caption:
        'Celebrating your big milestone under string lights and flickering taper candles — a night I wish we could bottle up and revisit anytime.',
    },
  ],
};

export function loadSavedConfig(): BirthdayConfig {
  // First check URL hash for shared birthday link
  try {
    if (typeof window !== 'undefined' && window.location.hash.startsWith('#wish=')) {
      const encoded = window.location.hash.slice('#wish='.length);
      const decoded = decodeShareConfig(encoded);
      if (decoded) {
        return {
          ...DEFAULT_BIRTHDAY_CONFIG,
          ...decoded,
          memories:
            decoded.memories && decoded.memories.length > 0
              ? decoded.memories
              : DEFAULT_BIRTHDAY_CONFIG.memories,
          milestones:
            decoded.milestones && decoded.milestones.length > 0
              ? decoded.milestones
              : DEFAULT_BIRTHDAY_CONFIG.milestones,
        };
      }
    }
  } catch {
    // Ignore malformed hash
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_BIRTHDAY_CONFIG;
    const parsed = JSON.parse(raw) as Partial<BirthdayConfig>;
    return {
      ...DEFAULT_BIRTHDAY_CONFIG,
      ...parsed,
      memories:
        Array.isArray(parsed.memories) && parsed.memories.length > 0
          ? parsed.memories
          : DEFAULT_BIRTHDAY_CONFIG.memories,
      milestones:
        Array.isArray(parsed.milestones) && parsed.milestones.length > 0
          ? parsed.milestones
          : DEFAULT_BIRTHDAY_CONFIG.milestones,
    };
  } catch {
    return DEFAULT_BIRTHDAY_CONFIG;
  }
}

export function saveConfig(config: BirthdayConfig): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    return true;
  } catch {
    return false;
  }
}

export function clearSavedConfig(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function encodeShareConfig(config: BirthdayConfig): string {
  // Encode text fields & built-in photo choices (omit large base64 uploads to keep URL compact)
  const shareable = {
    recipientName: config.recipientName,
    senderName: config.senderName,
    birthdayDate: config.birthdayDate,
    turningAge: config.turningAge,
    heroKicker: config.heroKicker,
    heroHeadline: config.heroHeadline,
    heroSubtitle: config.heroSubtitle,
    letterTitle: config.letterTitle,
    letterSalutation: config.letterSalutation,
    letterBody: config.letterBody,
    letterSignOff: config.letterSignOff,
    secretWish: config.secretWish,
    selectedSongId: config.selectedSongId === 'custom' ? 'happy-birthday-piano' : config.selectedSongId,
    slideshowIntervalSec: config.slideshowIntervalSec,
    animationTheme: config.animationTheme,
    milestones: config.milestones,
    memories: config.memories.map((m) => ({
      ...m,
      imageUrl: m.imageUrl.startsWith('data:') ? memoryCoastalRoadtrip : m.imageUrl,
    })),
  };

  const json = JSON.stringify(shareable);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeShareConfig(encoded: string): Partial<BirthdayConfig> | null {
  try {
    const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const padLength = (4 - (padded.length % 4)) % 4;
    const base64 = padded + '='.repeat(padLength);
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json) as Partial<BirthdayConfig>;
  } catch {
    return null;
  }
}

/**
 * Compresses an uploaded image file to a clean JPEG data URL so it displays sharply
 * and fits comfortably inside cloud storage.
 */
export function compressImageFile(file: File, maxDimension = 1200, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode image'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}
