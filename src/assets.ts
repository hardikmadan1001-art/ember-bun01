import originals from './originals.json';

export const media = (file: string) => import.meta.env.BASE_URL + 'media/' + file;
export type Clip = 'opening' | 'sauce' | 'cheese';
export const clipLength: Record<Clip, number> = { opening: 106, sauce: 106, cheese: 83 };
export const movieUrls = (clip: Clip) => [media(clip + '.mp4'), originals[clip]];
export function pictureUrls(key: 'start' | 'lineup' | 'berry' | 'kiwi' | 'banana' | 'strawberry') {
  const url = originals[key];
  return [media(key + '.webp'), 'https://images.higgs.ai/?default=1&output=webp&url=' +
    encodeURIComponent(url) + '&w=' + (key === 'start' || key === 'lineup' ? 1920 : 2048) + '&q=85', url];
}

export async function artwork(urls: string[]): Promise<HTMLImageElement> {
  for (const url of urls) {
    try {
      const image = new Image();
      image.decoding = 'async';
      image.src = url;
      await image.decode();
      return image;
    } catch { /* Try the original on a failed derivative. */ }
  }
  throw new Error('The supplied photograph is unavailable.');
}

export async function response(url: string, timeoutMs = 10000) {
  const result = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!result.ok) throw new Error('Could not load ' + url);
  return result;
}

export const clamp = (v: number, min = 0, max = 1) => Math.min(Math.max(v, min), max);
export const mix = (a: number, b: number, f: number) => a + (b - a) * f;
export const segment = (v: number, a: number, b: number) => clamp((v - a) / (b - a));
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const outCubic = (t: number) => 1 - (1 - t) ** 3;
export const inOutCubic = (t: number) => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
