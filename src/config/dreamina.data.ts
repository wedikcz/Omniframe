import type { AspectRatio } from './models.registry.ts';
import type {
  DreaminaAvatarConfig,
  DreaminaCaptionItem,
  DreaminaExportPresetId,
  DreaminaTemplateDTO,
  DreaminaVideoClip,
} from '../lib/studioTypes.ts';
import { SHOWCASE_MEDIA } from './showcase.data.ts';

export interface DreaminaExportPreset {
  id: DreaminaExportPresetId;
  label: string;
  platform: string;
  aspectRatio: AspectRatio;
  resolution: string;
  fps: number;
  bitrateMbps: number;
  maxDurationSec: number;
  safeZoneNote: string;
}

export const DREAMINA_EXPORT_PRESETS: DreaminaExportPreset[] = [
  {
    id: 'tiktok_916',
    label: 'TikTok Vertical',
    platform: 'TikTok',
    aspectRatio: '9:16',
    resolution: '1080×1920',
    fps: 30,
    bitrateMbps: 16,
    maxDurationSec: 180,
    safeZoneNote: 'Spodní zóna 220 px volná pro popisek a ikony TikTok.',
  },
  {
    id: 'reels_916',
    label: 'Instagram Reels',
    platform: 'Instagram',
    aspectRatio: '9:16',
    resolution: '1080×1920',
    fps: 30,
    bitrateMbps: 18,
    maxDurationSec: 90,
    safeZoneNote: 'Střed 4:5 zůstává bezpečný pro mřížku profilu.',
  },
  {
    id: 'shorts_916',
    label: 'YouTube Shorts',
    platform: 'YouTube',
    aspectRatio: '9:16',
    resolution: '1080×1920',
    fps: 60,
    bitrateMbps: 22,
    maxDurationSec: 60,
    safeZoneNote: 'Optimalizováno pro 60fps plynulý pohyb a HDR kontrast.',
  },
  {
    id: 'youtube_169',
    label: 'YouTube Cinema 4K',
    platform: 'YouTube',
    aspectRatio: '16:9',
    resolution: '3840×2160',
    fps: 24,
    bitrateMbps: 45,
    maxDurationSec: 600,
    safeZoneNote: 'Filmový standard 24fps s nativním Audio Sync.',
  },
  {
    id: 'square_11',
    label: 'Feed čtverec 1:1',
    platform: 'Instagram / X',
    aspectRatio: '1:1',
    resolution: '1080×1080',
    fps: 30,
    bitrateMbps: 14,
    maxDurationSec: 120,
    safeZoneNote: 'Ideální pro produktová videa a karusely.',
  },
];

export const DEFAULT_AVATAR_CONFIG: DreaminaAvatarConfig = {
  enabled: false,
  avatarName: 'Eva (Moderátorka)',
  voiceStyle: 'Přirozený český hlas · Energie',
  script: 'Tenhle záběr vznikl celý za 30 sekund přímo v OmniFrame Dreamina Studiu.',
  lipSyncStrength: 0.9,
};

export const DREAMINA_TEMPLATE_CATEGORIES = [
  'Vše',
  'Trendy',
  'Produkt & Reklama',
  'Cestování',
  'Lip-Sync Avatar',
  'Hudba & Beat',
];

export const OFFICIAL_DREAMINA_TEMPLATES: DreaminaTemplateDTO[] = [
  {
    id: 'tpl-coastal-beat',
    slug: 'coastal-beat-drop',
    title: 'Noční pobřeží · Beat Drop',
    category: 'Hudba & Beat',
    description: 'Dynamický 3-scénový střih na 124 BPM s přechodem Flash a automatickými titulky.',
    aspectRatio: '9:16',
    exportPreset: 'tiktok_916',
    bpm: 124,
    durationSec: 11.6,
    thumbnailUrl: SHOWCASE_MEDIA.coastal,
    remixCount: 184,
    isOfficial: true,
    authorName: 'OmniFrame Studio',
    clips: [
      {
        id: 'c-coastal-1',
        label: 'Intro kupé v mlze',
        mediaUrl: SHOWCASE_MEDIA.coastal,
        startSec: 0,
        durationSec: 3.9,
        speed: 1,
        volume: 0.85,
        filter: 'cinematic',
        transition: 'flash',
        modelId: 'own-seedance-2.5-pro',
        prompt: 'Dark metallic coupe drifting along misty Pacific cliff road at blue hour',
        seed: 402918,
        beatLocked: true,
      },
      {
        id: 'c-coastal-2',
        label: 'Kyoto neon déšť',
        mediaUrl: SHOWCASE_MEDIA.kyoto,
        startSec: 3.9,
        durationSec: 3.8,
        speed: 1.15,
        volume: 0.8,
        filter: 'vibrant',
        transition: 'zoom',
        modelId: 'own-seedance-2.5-pro',
        prompt: 'Rain-slicked Kyoto lantern street reflections, fast dolly push',
        seed: 881204,
        beatLocked: true,
      },
      {
        id: 'c-coastal-3',
        label: 'Alpský FPV finále',
        mediaUrl: SHOWCASE_MEDIA.alpine,
        startSec: 7.7,
        durationSec: 3.9,
        speed: 1.25,
        volume: 0.9,
        filter: 'cinematic',
        transition: 'fade',
        modelId: 'own-seedance-2.5-pro',
        prompt: 'Dolomites ridge FPV golden hour sweep bursting above clouds',
        seed: 710233,
        beatLocked: true,
      },
    ],
    audioTracks: [
      {
        id: 'a-coastal-music',
        label: 'Night Drive Synth (124 BPM)',
        kind: 'music',
        startSec: 0,
        durationSec: 11.6,
        volume: 0.85,
        bpm: 124,
        muted: false,
      },
      {
        id: 'a-coastal-sfx',
        label: 'Riser + Sub Impact',
        kind: 'sfx',
        startSec: 3.5,
        durationSec: 1.2,
        volume: 0.7,
        bpm: 124,
        muted: false,
      },
    ],
    captions: [
      {
        id: 'cap-coastal-1',
        text: 'Když noc rozsvítí asfalt',
        startSec: 0.3,
        endSec: 3.6,
        style: 'bold_pop',
        position: 'center',
        color: '#F59E0B',
      },
      {
        id: 'cap-coastal-2',
        text: 'Každý střih přesně na beat',
        startSec: 4.1,
        endSec: 7.4,
        style: 'neon_glow',
        position: 'bottom',
        color: '#38BDF8',
      },
      {
        id: 'cap-coastal-3',
        text: 'Vytvořeno zdarma v Seedance 2.5 PRO',
        startSec: 7.9,
        endSec: 11.2,
        style: 'karaoke',
        position: 'bottom',
        color: '#FDE68A',
      },
    ],
  },
  {
    id: 'tpl-product-macro',
    slug: 'product-luxury-macro',
    title: 'Luxusní produkt · Macro Reveal',
    category: 'Produkt & Reklama',
    description: 'Čistá reklamní šablona pro Reels a Shorts s pomalým přiblížením a minimalistickými titulky.',
    aspectRatio: '9:16',
    exportPreset: 'reels_916',
    bpm: 96,
    durationSec: 10,
    thumbnailUrl: SHOWCASE_MEDIA.watch,
    remixCount: 142,
    isOfficial: true,
    authorName: 'OmniFrame Studio',
    clips: [
      {
        id: 'c-watch-1',
        label: 'Detail ciferníku',
        mediaUrl: SHOWCASE_MEDIA.watch,
        startSec: 0,
        durationSec: 5,
        speed: 0.85,
        volume: 0.6,
        filter: 'cinematic',
        transition: 'fade',
        modelId: 'own-seedance-2.5-pro',
        prompt: 'Macro commercial shot of titanium chronograph watch on wet dark slate',
        seed: 194502,
        beatLocked: true,
      },
      {
        id: 'c-watch-2',
        label: 'Architektura světla',
        mediaUrl: SHOWCASE_MEDIA.atrium,
        startSec: 5,
        durationSec: 5,
        speed: 1,
        volume: 0.6,
        filter: 'warm',
        transition: 'slide',
        modelId: 'own-seedance-2.5-pro',
        prompt: 'Brutalist concrete gallery atrium sunbeams warm architectural reflection',
        seed: 330911,
        beatLocked: true,
      },
    ],
    audioTracks: [
      {
        id: 'a-watch-music',
        label: 'Minimal Piano Pulse (96 BPM)',
        kind: 'music',
        startSec: 0,
        durationSec: 10,
        volume: 0.72,
        bpm: 96,
        muted: false,
      },
    ],
    captions: [
      {
        id: 'cap-watch-1',
        text: 'Preciznost v každém detailu',
        startSec: 0.6,
        endSec: 4.5,
        style: 'minimal',
        position: 'bottom',
        color: '#FFFFFF',
      },
      {
        id: 'cap-watch-2',
        text: 'Nová kolekce · Bez kompromisů',
        startSec: 5.3,
        endSec: 9.5,
        style: 'minimal',
        position: 'center',
        color: '#F59E0B',
      },
    ],
  },
  {
    id: 'tpl-avatar-creator',
    slug: 'ai-avatar-viral-hook',
    title: 'Lip-Sync Avatar · Virální hook',
    category: 'Lip-Sync Avatar',
    description: 'Mluvící AI moderátor s karaoke titulky pro rychlá vysvětlovací videa a recenze.',
    aspectRatio: '9:16',
    exportPreset: 'shorts_916',
    bpm: 112,
    durationSec: 12,
    thumbnailUrl: SHOWCASE_MEDIA.portrait,
    remixCount: 215,
    isOfficial: true,
    authorName: 'OmniFrame Studio',
    clips: [
      {
        id: 'c-avatar-1',
        label: 'Hook na kameru',
        mediaUrl: SHOWCASE_MEDIA.portrait,
        startSec: 0,
        durationSec: 6,
        speed: 1,
        volume: 1,
        filter: 'warm',
        transition: 'zoom',
        modelId: 'own-seedance-2.5-pro',
        prompt: 'Editorial portrait vocalist beside condenser mic, expressive crisp lip-sync',
        seed: 553910,
        beatLocked: false,
      },
      {
        id: 'c-avatar-2',
        label: 'B-Roll ukázka výsledku',
        mediaUrl: SHOWCASE_MEDIA.coastal,
        startSec: 6,
        durationSec: 6,
        speed: 1.1,
        volume: 0.4,
        filter: 'cinematic',
        transition: 'fade',
        modelId: 'own-seedance-2.5-pro',
        prompt: 'Cinema b-roll showcase blue hour coupe anamorphic shot',
        seed: 402918,
        beatLocked: true,
      },
    ],
    audioTracks: [
      {
        id: 'a-avatar-vo',
        label: 'Český Lip-Sync hlas (AI)',
        kind: 'voiceover',
        startSec: 0,
        durationSec: 11.5,
        volume: 1,
        bpm: 112,
        muted: false,
      },
      {
        id: 'a-avatar-bed',
        label: 'Podcast Lofi Bed',
        kind: 'music',
        startSec: 0,
        durationSec: 12,
        volume: 0.35,
        bpm: 112,
        muted: false,
      },
    ],
    captions: [
      {
        id: 'cap-av-1',
        text: 'Věděli jste, že tohle jde úplně zdarma?',
        startSec: 0.2,
        endSec: 3.4,
        style: 'karaoke',
        position: 'center',
        color: '#F59E0B',
      },
      {
        id: 'cap-av-2',
        text: 'Stačí vložit scénář a vybrat avatara',
        startSec: 3.6,
        endSec: 7.4,
        style: 'bold_pop',
        position: 'bottom',
        color: '#FFFFFF',
      },
      {
        id: 'cap-av-3',
        text: 'Hotové video exportujete jedním klikem',
        startSec: 7.6,
        endSec: 11.5,
        style: 'karaoke',
        position: 'bottom',
        color: '#A7F3D0',
      },
    ],
  },
  {
    id: 'tpl-travel-fpv',
    slug: 'alpine-travel-cinema',
    title: 'Cestovatelský film · 16:9',
    category: 'Cestování',
    description: 'Širokoúhlá FPV cesta z hor přes město až do tiché galerie pro YouTube 4K.',
    aspectRatio: '16:9',
    exportPreset: 'youtube_169',
    bpm: 108,
    durationSec: 15,
    thumbnailUrl: SHOWCASE_MEDIA.alpine,
    remixCount: 97,
    isOfficial: true,
    authorName: 'OmniFrame Studio',
    clips: [
      {
        id: 'c-tr-1',
        label: 'Dolomity východ slunce',
        mediaUrl: SHOWCASE_MEDIA.alpine,
        startSec: 0,
        durationSec: 5,
        speed: 1,
        volume: 0.8,
        filter: 'cinematic',
        transition: 'fade',
        modelId: 'own-seedance-2.5-pro',
        prompt: 'Dolomites ridge FPV golden hour sunrise sweeping pass',
        seed: 710233,
        beatLocked: true,
      },
      {
        id: 'c-tr-2',
        label: 'Večerní ulička v Kjótu',
        mediaUrl: SHOWCASE_MEDIA.kyoto,
        startSec: 5,
        durationSec: 5,
        speed: 0.9,
        volume: 0.7,
        filter: 'vintage',
        transition: 'slide',
        modelId: 'own-seedance-2.5-pro',
        prompt: 'Lantern lit Kyoto cobblestone rain alley evening study',
        seed: 881204,
        beatLocked: true,
      },
      {
        id: 'c-tr-3',
        label: 'Ticho v galerii',
        mediaUrl: SHOWCASE_MEDIA.atrium,
        startSec: 10,
        durationSec: 5,
        speed: 0.95,
        volume: 0.65,
        filter: 'warm',
        transition: 'fade',
        modelId: 'own-seedance-2.5-pro',
        prompt: 'Brutalist museum atrium angled sunlight slow push',
        seed: 330911,
        beatLocked: true,
      },
    ],
    audioTracks: [
      {
        id: 'a-tr-music',
        label: 'Cinematic Horizon (108 BPM)',
        kind: 'music',
        startSec: 0,
        durationSec: 15,
        volume: 0.78,
        bpm: 108,
        muted: false,
      },
    ],
    captions: [
      {
        id: 'cap-tr-1',
        text: 'Tři světy. Jeden plynulý příběh.',
        startSec: 0.8,
        endSec: 5.5,
        style: 'minimal',
        position: 'bottom',
        color: '#FDE68A',
      },
      {
        id: 'cap-tr-2',
        text: 'Generováno v rozlišení 4K · Seedance 2.5 PRO',
        startSec: 9.5,
        endSec: 14.2,
        style: 'minimal',
        position: 'bottom',
        color: '#FFFFFF',
      },
    ],
  },
];

export function buildAutoCaptionsFromScript(
  script: string,
  totalDurationSec: number,
  style: DreaminaCaptionItem['style'] = 'karaoke'
): DreaminaCaptionItem[] {
  const words = script
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return [];
  const chunkSize = 5;
  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += chunkSize) {
    chunks.push(words.slice(i, i + chunkSize).join(' '));
  }
  const segLen = Math.max(1.2, totalDurationSec / chunks.length);
  return chunks.map((text, idx) => ({
    id: `cap-auto-${Date.now()}-${idx}`,
    text,
    startSec: Number((idx * segLen).toFixed(2)),
    endSec: Number(Math.min(totalDurationSec, (idx + 1) * segLen - 0.1).toFixed(2)),
    style,
    position: 'bottom',
    color: idx % 2 === 0 ? '#F59E0B' : '#FFFFFF',
  }));
}

export function alignClipsToBeatGrid(
  clips: DreaminaVideoClip[],
  bpm: number,
  beatsPerClip = 8
): { clips: DreaminaVideoClip[]; totalDurationSec: number; beatIntervalSec: number } {
  const safeBpm = Math.max(60, Math.min(200, bpm || 120));
  const beatIntervalSec = 60 / safeBpm;
  const clipDuration = Number((beatIntervalSec * Math.max(2, beatsPerClip)).toFixed(2));
  let cursor = 0;
  const updated = clips.map((clip) => {
    const startSec = Number(cursor.toFixed(2));
    cursor += clipDuration;
    return {
      ...clip,
      startSec,
      durationSec: clipDuration,
      beatLocked: true,
    };
  });
  return {
    clips: updated,
    totalDurationSec: Number(Math.max(clipDuration, cursor).toFixed(2)),
    beatIntervalSec: Number(beatIntervalSec.toFixed(3)),
  };
}
