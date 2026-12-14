import { clamp, clipLength, media, movieUrls, response, type Clip } from './assets';

type Picture = ImageBitmap | HTMLImageElement;
type Index = `${Clip}:${number}`;
type Pack = { data: ArrayBuffer; offsets: number[] };
const id = (clip: Clip, index: number): Index => `${clip}:${index}`;
const bitmap = async (blob: Blob): Promise<Picture> => {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(blob); } catch { /* Safari can fall through to a decoded image. */ }
  }
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally { URL.revokeObjectURL(url); }
};

export class Frames {
  private readonly decoded = new Map<Index, Picture>();
  private readonly blobs = new Map<Index, Blob>();
  private readonly loading = new Set<Index>();
  private readonly packs = new Map<Clip, Promise<Pack>>();
  private readonly readyPacks = new Map<Clip, Pack>();
  private readonly started = new Set<Clip>();
  private readonly timers = new Map<Clip, number>();
  private readonly done = new Set<Clip>();
  private desired?: { clip: Clip; frame: number; direction: number };
  private worker?: Worker;
  private limit = 36;
  private stopped = false;
  private priority?: Clip;

  constructor(private updated: () => void, private host: HTMLElement) {
    if (typeof VideoDecoder === 'function' && typeof OffscreenCanvas === 'function' && typeof Worker === 'function') {
      try {
        this.worker = new Worker(new URL('./film.worker.ts', import.meta.url), { type: 'module' });
        this.worker.onmessage = this.receive;
        this.worker.onerror = () => this.disableWorker();
      } catch { this.disableWorker(); }
    }
    host.dataset.engine = this.worker ? 'webcodecs' : 'frames';
  }

  resize(mobile: boolean) { this.limit = mobile ? 16 : 36; this.trim(); }

  prime(clip: Clip, immediatePack = false) {
    if (this.started.has(clip)) {
      if (immediatePack) this.pack(clip);
      return;
    }
    this.started.add(clip);
    this.post(clip);
    if (immediatePack || !this.worker) this.pack(clip);
    else this.timers.set(clip, window.setTimeout(() => {
      if (!this.blobs.has(id(clip, 0))) this.pack(clip);
    }, clip === 'opening' ? 900 : 510));
  }

  private post(clip: Clip) {
    this.worker?.postMessage({ clip, urls: movieUrls(clip).map((url) => new URL(url, document.baseURI).href) });
  }

  private receive = ({ data }: MessageEvent<{ clip: Clip; index: number; blob?: Blob; unavailable?: boolean; complete?: boolean }>) => {
    if (this.stopped) return;
    if (data.unavailable) { this.pack(data.clip); return; }
    if (data.complete) this.done.add(data.clip);
    if (data.blob) {
      this.blobs.set(id(data.clip, data.index), data.blob);
      this.host.dataset.decoded = String(this.blobs.size);
    }
    if (this.desired?.clip === data.clip) this.prefetch();
  };

  private disableWorker() {
    this.worker?.terminate();
    this.worker = undefined;
    this.host.dataset.engine = 'frames';
    this.started.forEach((clip) => this.pack(clip));
  }

  private pack(clip: Clip) {
    if (this.packs.has(clip) || this.stopped) return;
    const request = Promise.all([
      response(media(clip + '.pack')).then((result) => result.arrayBuffer()),
      response(media(clip + '.json')).then((result) => result.json() as Promise<number[]>),
    ]).then(([data, offsets]) => {
      if (this.stopped) return { data, offsets };
      this.readyPacks.set(clip, { data, offsets });
      if (this.desired?.clip === clip) this.prefetch();
      this.updated();
      return { data, offsets };
    });
    this.packs.set(clip, request);
    void request.catch(() => { this.host.dataset.fallback = 'still'; });
  }

  seek(clip: Clip, frame: number, direction: number) {
    const seen = this.started.has(clip);
    this.prime(clip);
    if (this.priority !== clip && seen) this.post(clip);
    this.priority = clip;
    this.desired = { clip, frame: Math.round(frame), direction };
    this.prefetch();
  }

  private prefetch() {
    const desired = this.desired;
    if (!desired) return;
    this.request(desired.clip, desired.frame);
    this.request(desired.clip, desired.frame + 1);
    for (let offset = 1; offset <= 8 && this.loading.size < 5; offset++) {
      this.request(desired.clip, desired.frame + offset * desired.direction);
      if (offset <= 3) this.request(desired.clip, desired.frame - offset * desired.direction);
    }
    if (this.done.has(desired.clip) && !this.blobs.has(id(desired.clip, desired.frame))) this.pack(desired.clip);
  }

  request(clip: Clip, index: number) {
    if (index < 0 || index >= clipLength[clip] || this.stopped) return;
    const key = id(clip, index);
    if (this.decoded.has(key) || this.loading.has(key)) return;
    let blob = this.blobs.get(key);
    const pack = this.readyPacks.get(clip);
    if (!blob && pack) blob = new Blob([pack.data.slice(pack.offsets[index], pack.offsets[index + 1])], { type: 'image/jpeg' });
    if (!blob || this.loading.size >= 8) return;
    this.loading.add(key);
    void bitmap(blob).then((picture) => {
      if (this.stopped) { if ('close' in picture) picture.close(); return; }
      this.decoded.set(key, picture);
      this.trim();
      this.updated();
    }).catch(() => { this.pack(clip); }).finally(() => { this.loading.delete(key); });
  }

  get(clip: Clip, value: number, nearest = true) {
    const frame = clamp(Math.round(value), 0, clipLength[clip] - 1);
    const find = (index: number) => {
      const key = id(clip, index);
      const candidate = this.decoded.get(key);
      if (candidate) {
        this.decoded.delete(key);
        this.decoded.set(key, candidate);
      }
      return candidate;
    };
    const exact = find(frame);
    if (exact || !nearest) return exact;
    for (let radius = 1; radius <= 15; radius++) {
      const approximate = find(frame - radius) || find(frame + radius);
      if (approximate) return approximate;
    }
    return undefined;
  }

  private trim() {
    while (this.decoded.size > this.limit) {
      const key = this.decoded.keys().next().value!;
      const picture = this.decoded.get(key);
      if (picture && 'close' in picture) picture.close();
      this.decoded.delete(key);
    }
  }

  dispose() {
    this.stopped = true;
    this.worker?.terminate();
    this.timers.forEach((timer) => clearTimeout(timer));
    this.decoded.forEach((picture) => { if ('close' in picture) picture.close(); });
    this.decoded.clear();
    this.blobs.clear();
    this.readyPacks.clear();
  }
}
