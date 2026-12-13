import { posterTemplates, suggestPoster } from '../../api/src/shared/posters';

export const classicCovers = [
  { src: '/covers/event-ribbon.jpg', tone: 'teal' },
  { src: '/covers/event-chrome.jpg', tone: 'plum' },
  { src: '/covers/event-glass.jpg', tone: 'slate' },
  { src: '/covers/project-paper.jpg', tone: 'blue' },
  { src: '/covers/project-amber.jpg', tone: 'amber' },
  { src: '/covers/project-structure.jpg', tone: 'graphite' },
  { src: '/covers/cover-robotics.webp', tone: 'blue' },
  { src: '/covers/cover-circuit-riso.webp', tone: 'red' },
  { src: '/covers/cover-glass-loop.webp', tone: 'teal' },
  { src: '/covers/cover-ideas-paper.webp', tone: 'amber' },
] as const;

export type CoverTone = (typeof classicCovers)[number]['tone'] | 'poster';

export function uploadedCoverTone(image: HTMLImageElement): CoverTone {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 40;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return 'graphite';
  try {
    context.drawImage(image, 0, 0, 40, 40);
    const pixels = context.getImageData(0, 0, 40, 40).data;
    const tones = ['red', 'amber', 'teal', 'slate', 'plum'] as const;
    const weights = new Array<number>(tones.length).fill(0);
    for (let index = 0; index < pixels.length; index += 4) {
      const red = pixels[index]!; const green = pixels[index + 1]!; const blue = pixels[index + 2]!;
      const max = Math.max(red, green, blue); const min = Math.min(red, green, blue);
      const chroma = max - min;
      if (pixels[index + 3]! < 128 || max < 50 || chroma < 35 || chroma / max < .2) continue;
      const hue = (60 * (max === red ? (green - blue) / chroma : max === green ? (blue - red) / chroma + 2 : (red - green) / chroma + 4) + 360) % 360;
      const bucket = hue < 20 || hue >= 345 ? 0 : hue < 70 ? 1 : hue < 170 ? 2 : hue < 260 ? 3 : 4;
      weights[bucket]! += chroma * pixels[index + 3]! / 255;
    }
    const strongest = Math.max(...weights);
    return strongest ? tones[weights.indexOf(strongest)]! : 'graphite';
  } catch {
    return 'graphite';
  }
}

export function activityCover({ title, coverUrl }: { title: string; coverUrl?: string | null }) {
  if (coverUrl?.startsWith('/api/covers/')) {
    return { src: coverUrl, tone: 'graphite' as const, custom: true };
  }
  const classic = classicCovers.find(cover => cover.src === coverUrl);
  if (classic) return { ...classic, custom: false };
  const poster = posterTemplates.find(option => option.src === coverUrl) ?? suggestPoster(title);
  return { ...poster, tone: 'poster' as const, custom: false };
}
