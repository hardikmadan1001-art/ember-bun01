import { motion } from './motion-preference';
import { artwork, clamp, inOutCubic, media, mix, pictureUrls, segment, smooth, type Clip } from './assets';
import { Frames } from './frames';
import { Playhead } from './playhead';

interface Geometry { w: number; h: number; fw: number; fh: number; x: number; y: number; pw: number; ph: number; px: number; py: number; u: number }
const hold = (clip: Clip) => media(clip + '-hold.webp');
const phase = (s: number, a: number, b: number) => smooth(segment(s, a, b));
const FIRST_SCROLL = .011;
// Match the sauce shot's incoming slope, then ease into the ingredient hold.
const explode = (t: number) => smooth(t) + .30 * t * (1 - t) ** 2;
// Anchor labels to the same food positions as the supplied storyboard.
const calloutAnchors = [
  { x: .612, y: .232, dx: 154, dy: -166 },
  { x: .595, y: .357, dx: 146, dy: -70 },
  { x: .617, y: .598, dx: 178, dy: 126 },
  { x: .598, y: .710, dx: 146, dy: 218 },
];

export class Film {
  private readonly stage: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly buffer = document.createElement('canvas');
  private readonly bctx: CanvasRenderingContext2D;
  private readonly frames: Frames;
  private readonly observer: IntersectionObserver;
  private readonly resizeObserver: ResizeObserver;
  private readonly layers: Record<string, HTMLElement>;
  private readonly stops: HTMLButtonElement[];
  private readonly callouts: HTMLButtonElement[];
  private readonly tags: HTMLElement[];
  private readonly holds = new Map<Clip, HTMLImageElement>();
  private assembled?: HTMLImageElement;
  private start?: HTMLImageElement;
  private readonly playhead = new Playhead();
  private width = 0;
  private height = 0;
  private distance = 1;
  private storyTop = 0;
  private scene = '';
  private snapshot?: HTMLCanvasElement;
  private dissolve?: { began: number; duration: number };
  private exit = -1;
  private lineup?: HTMLImageElement;
  private rawLineup?: HTMLImageElement;
  private dirty = true;
  private visible = true;
  private introFinished = true;
  private boot: number | undefined;
  private bootDeadline = 0;
  private lastProgress = -1;
  private signature = '';
  private previousPhoto?: { clip: Clip; picture: CanvasImageSource };
  private dpr = 1;
  private mobile = false;

  constructor(private story: HTMLElement, private jump: (progress: number, immediate?: boolean) => void) {
    this.stage = story.querySelector('.film-stage')!;
    this.canvas = story.querySelector('canvas')!;
    this.ctx = this.canvas.getContext('2d', { alpha: false })!;
    this.bctx = this.buffer.getContext('2d')!;
    this.layers = Object.fromEntries([...story.querySelectorAll<HTMLElement>('[data-layer]')].map((element) => [element.dataset.layer!, element]));
    this.stops = [...story.querySelectorAll<HTMLButtonElement>('[data-progress]:not(.film-arrow)')];
    this.callouts = [...story.querySelectorAll<HTMLButtonElement>('.callout')];
    this.tags = [...story.querySelectorAll<HTMLElement>('.plate-tags button')];
    this.frames = new Frames(() => { this.dirty = true; }, this.stage);
    this.observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !this.visible) {
        this.playhead.reset(this.progress());
        this.dirty = true;
      }
      this.visible = entry.isIntersecting;
    });
    this.observer.observe(this.stage);
    this.resizeObserver = new ResizeObserver(this.resize);
    this.resizeObserver.observe(this.stage);
    this.resize();
    void artwork([media('assembled.webp'), hold('cheese')]).then((image) => { this.assembled = image; this.dirty = true; }).catch(() => {});
    void artwork(pictureUrls('start')).then((image) => { this.start = image; this.dirty = true; }).catch(() => {});
    void artwork([media('lineup-landing.webp'), ...pictureUrls('lineup')]).then((image) => { this.lineup = image; this.dirty = true; }).catch(() => {});
    void artwork(pictureUrls('lineup')).then((image) => { this.rawLineup = image; this.dirty = true; }).catch(() => {});
    for (const clip of ['opening', 'sauce', 'cheese'] as const) {
      void artwork([hold(clip)]).then((image) => { this.holds.set(clip, image); this.dirty = true; }).catch(() => {});
    }
    if (!motion.matches) this.frames.prime('sauce');
  }

  private resize = () => {
    const { clientWidth: w, clientHeight: h } = this.stage;
    this.width = w;
    this.height = h;
    this.distance = Math.max(1, this.story.offsetHeight - h);
    this.storyTop = this.story.getBoundingClientRect().top + scrollY;
    this.mobile = w <= 820;
    this.dissolve = undefined;
    this.scene = '';
    this.dpr = Math.min(this.mobile ? 1.5 : 2, devicePixelRatio || 1);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.buffer.width = this.canvas.width;
    this.buffer.height = this.canvas.height;
    this.frames.resize(this.mobile);
    this.lastProgress = -1;
    this.dirty = true;
  };

  private geometry(s: number): Geometry {
    const w = this.width, h = this.height;
    const u = Math.min(w / 1440, h / 810);
    const k2 = inOutCubic(segment(s, .02, .14));
    const fw = this.mobile ? Math.min(w * 2.2, h * 1.49) : mix(1394, 1477, k2) * u;
    const fh = fw * 9 / 16;
    const x = this.mobile ? mix(.5, .385, k2) * w - .485 * fw
      : w / 2 + mix(4, -16, k2) * u - mix(.492, .48, k2) * fw;
    const y = this.mobile ? mix(.52, .53, k2) * h - fh / 2 : h / 2 + mix(-431, -374, k2) * u;
    const ratio = 2688 / 1520;
    const pw = this.mobile ? Math.min(w, Math.max(w * .62, (h - 290) * ratio)) : w;
    const ph = pw / ratio;
    const px = (w - pw) / 2;
    const py = this.mobile ? Math.min(h * .38, h - ph - 120) : h - ph;
    return { w, h, fw, fh, x, y, pw, ph, px, py, u };
  }

  private progress() {
    return clamp((scrollY - this.storyTop) / this.distance);
  }

  play() {
    this.boot = undefined;
    this.bootDeadline = performance.now() + 15000;
    this.introFinished = false;
    if (!motion.matches) this.frames.prime('opening');
    this.signature = '';
    this.playhead.reset(0);
    this.dirty = true;
    this.jump(0, true);
  }

  tick(now: number) {
    if (!this.visible || document.hidden) return;
    const raw = this.progress();
    const released = Math.max(0, scrollY - this.storyTop - this.distance);
    const s = this.playhead.follow(raw, now, motion.matches || released > this.height * .32);
    const exit = motion.matches ? 0 : phase(released, 0, this.height * .42);
    if (Math.abs(this.exit - exit) > .003) {
      this.stage.style.setProperty('--film-exit', String(exit));
      this.exit = exit;
    }
    if (raw > FIRST_SCROLL) this.introFinished = true;
    const direction = s >= this.lastProgress ? 1 : -1;
    if (Math.abs(s - this.lastProgress) > .00015 || s === raw && s !== this.lastProgress) {
      this.overlay(s);
      this.dirty = true;
      this.lastProgress = s;
    }

    let clip: Clip = 'opening', frame = 0;
    const scrollActive = this.introFinished && s > FIRST_SCROLL * .5;
    if (scrollActive) {
      if (s < .55) {
        clip = 'sauce';
        frame = (s < .30 ? mix(0, 2, segment(s, FIRST_SCROLL * .5, .30))
          : mix(2, 4.2, explode(segment(s, .30, .40)))) * 25;
      } else {
        clip = 'cheese';
        frame = mix(0, 82, smooth(segment(s, .55, .75)));
      }
    } else if (!motion.matches && !this.introFinished) {
      if (this.boot === undefined) {
        this.frames.seek('opening', 0, 1);
        if ((this.frames.get('opening', 0) || now >= this.bootDeadline) && (this.assembled || this.start)) this.boot = now;
      }
      frame = this.boot === undefined ? 0 : clamp((now - this.boot - 300) / 40, 0, 105);
    }

    const cover = !scrollActive && (motion.matches || this.introFinished || this.boot === undefined ||
      now - this.boot < 300 || frame >= 104.5);
    const scene = cover ? 'assembled' : clip;
    if (!motion.matches) {
      if (raw > .025 || frame > 12) this.frames.prime('sauce');
      if (raw > .27 || s > .25) this.frames.prime('cheese');
      if (this.boot !== undefined || scrollActive) this.frames.seek(clip, frame, direction);
      if (!scrollActive) this.frames.request('sauce', 0);
      if (clip === 'sauce' && s >= .30) this.frames.request('cheese', 0);
    }

    const stamp = scene + ':' + (cover || motion.matches ? 0 : Math.round(frame * 4));
    if (!this.dirty && this.signature === stamp && !this.dissolve) return;
    const heldChapter = (clip === 'sauce' && s >= .40) || (clip === 'cheese' && s >= .75);
    const active = !cover && !motion.matches;
    const exact = active ? this.frames.get(clip, Math.floor(frame), false) : undefined;
    const next = active && !heldChapter ? this.frames.get(clip, Math.ceil(frame), false) : undefined;
    const nearest = active && !heldChapter ? this.frames.get(clip, Math.floor(frame)) : undefined;
    const holdFrame = heldChapter || motion.matches && scrollActive ? this.holds.get(clip) : undefined;
    const previous = this.previousPhoto?.clip === clip ? this.previousPhoto.picture : undefined;
    const first = exact || holdFrame || (previous && this.size(previous)[0] ? previous : undefined) || nearest;
    let source = cover ? this.assembled ?? this.holds.get('cheese') ?? this.start : first;
    if (!source && !this.scene) source = this.assembled ?? this.start;
    // Keep the last composited image until the incoming shot is genuinely ready.
    if (!source && this.scene) return;
    if (exact || nearest) this.previousPhoto = { clip, picture: exact || nearest! };
    this.signature = stamp;
    this.dirty = false;
    if (this.scene && this.scene !== scene && !motion.matches) this.capture(now, scene === 'assembled' ? 490 : 365);
    this.scene = scene;
    this.canvas.dataset.source = cover && this.assembled ? 'assembled' : exact || nearest ? 'decoded' : holdFrame ? 'hold' : 'previous';
    this.canvas.dataset.scene = scene;
    this.draw(s, clip, frame, source, exact && next && next !== exact && frame % 1 > .04 ? next : undefined, cover);
    this.finishDissolve(now);
  }

  private capture(now: number, duration: number) {
    this.snapshot ??= document.createElement('canvas');
    this.snapshot.width = this.canvas.width;
    this.snapshot.height = this.canvas.height;
    this.snapshot.getContext('2d')?.drawImage(this.canvas, 0, 0);
    this.dissolve = { began: now, duration };
  }

  private finishDissolve(now: number) {
    if (!this.dissolve || !this.snapshot) return;
    const blend = phase(now, this.dissolve.began, this.dissolve.began + this.dissolve.duration);
    if (blend >= 1) { this.dissolve = undefined; return; }
    this.ctx.globalAlpha = 1 - blend;
    this.ctx.drawImage(this.snapshot, 0, 0, this.width, this.height);
    this.ctx.globalAlpha = 1;
  }

  private draw(s: number, clip: Clip, frame: number, image?: CanvasImageSource, next?: CanvasImageSource, cover = false) {
    const g = this.geometry(s);
    if (!g.w || !g.h) return;
    const c = this.ctx, b = this.bctx;
    const land = inOutCubic(segment(s, .75, .85));
    const opacity = phase(s, .765, .845);
    const lineup = motion.matches ? this.rawLineup : this.lineup;
    this.canvas.dataset.frame = clip + ':' + Math.round(frame);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.fillStyle = '#110e09';
    c.fillRect(0, 0, g.w, g.h);
    if (lineup && opacity > 0) {
      c.globalAlpha = opacity;
      c.drawImage(lineup, g.px, g.py, g.pw, g.ph);
      c.globalAlpha = 1;
    }
    if (!image || (motion.matches && opacity >= .99)) return;
    let { x, y, fw, fh } = g;
    if (cover) {
      x += fw * .493 * .13;
      y += fh * .53 * .13;
      fw *= .87;
      fh *= .87;
    }
    if (land > 0) {
      const sourceX = x + .493 * fw, sourceY = y + .53 * fh;
      const k = .151 * g.pw / (.346 * fw);
      const targetX = g.px + .4155 * g.pw;
      const targetY = g.py + .808 * g.ph - (.833 - .53) * fh * k;
      fw *= mix(1, k, land);
      fh = fw * 9 / 16;
      x = mix(sourceX, targetX, land) - .493 * fw;
      y = mix(sourceY, targetY, land) - .53 * fh;
    }
    b.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    b.clearRect(0, 0, g.w, g.h);
    b.globalCompositeOperation = 'source-over';
    b.globalAlpha = 1;
    b.drawImage(image, x, y, fw, fh);
    if (next) {
      b.globalAlpha = (frame % 1) * .6;
      b.drawImage(next, x, y, fw, fh);
      b.globalAlpha = 1;
    }
    if (land === 0) {
      if (y > 0) {
        const size = this.size(image);
        b.drawImage(image, 0, 0, size[0], 2, x, 0, fw, y + 1);
      }
      const fade = Math.min(fw * .32, Math.max(40, fw * .04));
      b.globalCompositeOperation = 'destination-in';
      const sides = b.createLinearGradient(x, 0, x + fw, 0);
      sides.addColorStop(0, '#0000'); sides.addColorStop(fade / fw, '#000');
      sides.addColorStop(1 - fade / fw, '#000'); sides.addColorStop(1, '#0000');
      b.fillStyle = sides; b.fillRect(0, 0, g.w, g.h);
      const bottom = b.createLinearGradient(0, y + fh - fade, 0, y + fh);
      bottom.addColorStop(0, '#000'); bottom.addColorStop(1, '#0000');
      b.fillStyle = bottom; b.fillRect(0, 0, g.w, g.h);
    } else {
      const factor = mix(3, 1, clamp(land * 3));
      b.globalCompositeOperation = 'destination-in';
      b.save();
      b.translate(x + .493 * fw, y + .53 * fh);
      b.scale(.217 * fw * factor, .375 * fh * factor);
      const mask = b.createRadialGradient(0, 0, 0, 0, 0, 1);
      mask.addColorStop(0, '#000'); mask.addColorStop(.80, '#000'); mask.addColorStop(1, '#0000');
      b.fillStyle = mask;
      b.fillRect(-12, -12, 24, 24);
      b.restore();
    }
    b.globalCompositeOperation = 'source-over';
    c.globalAlpha = motion.matches ? 1 - opacity : 1;
    c.drawImage(this.buffer, 0, 0, g.w, g.h);
    c.globalAlpha = 1;
  }

  private size(source: CanvasImageSource): [number, number] {
    if (source instanceof HTMLImageElement) return [source.naturalWidth, source.naturalHeight];
    const picture = source as ImageBitmap;
    return [picture.width, picture.height];
  }

  private overlay(s: number) {
    const g = this.geometry(s);
    const set = (name: string, amount: number, y = 0) => {
      const element = this.layers[name];
      element.style.setProperty('--layer-opacity', String(amount));
      element.style.setProperty('--layer-y', y + 'px');
      element.inert = amount < .25;
      element.setAttribute('aria-hidden', String(amount < .25));
    };
    set('opening', 1 - phase(s, .02, .085), -60 * g.u * phase(s, 0, .10));
    set('second', phase(s, .06, .12) * (1 - phase(s, .60, .72)), g.u * (26 * (1 - phase(s, .06, .12)) - 30 * phase(s, .60, .72)));
    set('third', phase(s, .80, .88), 30 * g.u * (1 - phase(s, .80, .88)));
    set('chapters', 1 - phase(s, .68, .76));
    set('arrows', phase(s, .10, .14) * (1 - phase(s, .58, .66)));
    set('ingredient', phase(s, .355, .39) * (1 - phase(s, .555, .585)));
    const exploded = this.geometry(.40);
    this.callouts.forEach((item, i) => {
      const anchor = calloutAnchors[i];
      const x = this.mobile ? exploded.x + anchor.x * exploded.fw + 7 : g.w / 2 + anchor.dx * g.u;
      const y = this.mobile ? exploded.y + anchor.y * exploded.fh : g.h / 2 + anchor.dy * g.u;
      const end = this.mobile ? g.w * .655 : g.w / 2 + 240 * g.u;
      const alpha = phase(s, .36 + .012 * i, .40 + .012 * i);
      item.style.left = x + 'px';
      item.style.top = y + 'px';
      item.style.setProperty('--line-width', Math.max(10, end - x) + 'px');
      item.style.opacity = String(alpha);
      item.style.setProperty('--line-scale', String(mix(.20, 1, alpha)));
      item.inert = alpha < .35;
    });
    this.tags.forEach((item, i) => {
      const alpha = phase(s, .83 + .01 * i, .89 + .01 * i);
      item.style.opacity = String(alpha);
      item.inert = alpha < .35;
    });
    this.stage.style.setProperty('--plate-top', g.py + 'px');
    this.stage.style.setProperty('--plate-height', g.ph + 'px');
    const chapter = s < .07 ? 0 : s < .36 ? 1 : s < .75 ? 2 : 3;
    this.stops.forEach((button, i) => {
      if (chapter === i) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    });
  }

  dispose() {
    this.observer.disconnect();
    this.resizeObserver.disconnect();
    this.frames.dispose();
  }
}
