import { motion } from './motion-preference';
import { artwork, media, pictureUrls } from './assets';
import { arrow, drinks, money, wrap } from './menu-data';

type Crop = readonly [number, number, number, number];
type FlavourArt = { images: HTMLImageElement[]; individual: boolean };
interface Wipe { primary: Animation; parts: Animation[] }

function sprite(kind: string, crop: Crop, width: number, art: FlavourArt, index: number) {
  const [x, y, w, h] = crop;
  const size = '--sprite-w:' + width + ';--sprite-h:' + width * h / w;
  const sheet = art.individual ? '' : ';--sheet-w:' + 2048 * width / w +
    ';--sheet-x:' + (-x * width / w) + ';--sheet-y:' + (-y * width / w);
  return '<span class="sprite ' + kind + (art.individual ? ' sprite-crop' : '') + '" style="' + size + sheet +
    ';--sprite-art:url(\'' + art.images[index].src + '\');"></span>';
}

export class Drinks {
  private readonly scene: HTMLElement;
  private readonly selector: HTMLElement;
  private readonly detail: HTMLElement;
  private readonly layerObserver: IntersectionObserver;
  private readonly sizeObserver: ResizeObserver;
  private readonly inView: IntersectionObserver;
  private readonly prepared = new Map<number, FlavourArt>();
  private readonly pending = new Map<number, Promise<FlavourArt>>();
  private index = 0;
  private requested = 0;
  private active = false;
  private wipe?: Wipe;
  private measurement?: CanvasRenderingContext2D | null;
  private sequence = 0;
  private gesture?: { id: number; x: number; y: number };

  constructor(private root: HTMLElement, private add: (id: string, art: HTMLElement, button: HTMLElement) => void,
    private announce: (text: string) => void) {
    this.scene = root.querySelector('#drink-stage')!;
    this.selector = root.querySelector('#drink-select')!;
    this.detail = root.querySelector('#drink-detail')!;
    root.querySelector('#drinks-arrows')!.innerHTML = '<button class="symbol" type="button" data-drink-step="-1" aria-label="Previous smoothie">' + arrow(true) +
      '</button><button class="symbol" type="button" data-drink-step="1" aria-label="Next smoothie">' + arrow() + '</button>';
    this.selector.innerHTML = drinks.map((drink, index) => '<button type="button" data-drink="' + index + '" style="--flavour:' +
      drink.color + '">' + drink.name + '</button>').join('');
    this.update();
    this.resize();
    this.layerObserver = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      this.start();
      this.layerObserver.disconnect();
    }, { rootMargin: '850px' });
    this.layerObserver.observe(root);
    this.inView = new IntersectionObserver(([entry]) => { root.dataset.visible = String(entry.isIntersecting); });
    this.inView.observe(root);
    this.sizeObserver = new ResizeObserver(this.resize);
    this.sizeObserver.observe(root);
    root.addEventListener('click', this.click);
    root.addEventListener('keydown', this.key);
    this.scene.addEventListener('pointerdown', (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      this.gesture = { id: event.pointerId, x: event.clientX, y: event.clientY };
      this.scene.setPointerCapture(event.pointerId);
    });
    this.scene.addEventListener('pointerup', (event) => {
      const from = this.gesture;
      this.gesture = undefined;
      if (!from || from.id !== event.pointerId) return;
      const dx = event.clientX - from.x, dy = event.clientY - from.y;
      if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy) * 1.25) this.move(dx < 0 ? 1 : -1);
    });
    this.scene.addEventListener('pointercancel', () => { this.gesture = undefined; });
  }

  private start() {
    if (this.active) return;
    this.active = true;
    void document.fonts.load('700 100px Poppins').catch(() => {
      // The same fit calculation works with the fallback font.
    });
    this.choose(this.index);
    drinks.forEach((_, i) => { void this.prepare(i).catch(() => {}); });
  }

  private prepare(index: number): Promise<FlavourArt> {
    const existing = this.pending.get(index);
    if (existing) return existing;
    const id = drinks[index].id;
    const task = Promise.all(Array.from({ length: 4 }, (_, i) =>
      artwork([media('blendy/' + id + '-' + i + '.webp')]),
    )).then((images) => ({ images, individual: true }))
      .catch(async () => {
        const sheet = await artwork(pictureUrls(id));
        return { images: [sheet, sheet, sheet, sheet], individual: false };
      })
      .then((loaded) => { this.prepared.set(index, loaded); return loaded; });
    this.pending.set(index, task);
    void task.catch(() => this.pending.delete(index));
    return task;
  }

  private resize = () => {
    const w = this.root.clientWidth;
    const h = this.root.clientHeight;
    const u = w <= 820 ? Math.min(w / 640, Math.max(230, h - 200) / 620) : Math.min(w / 1440, h / 900);
    this.root.style.setProperty('--du', String(u));
  };

  private update() {
    const drink = drinks[this.index];
    this.selector.querySelectorAll('button').forEach((item, i) => item.setAttribute('aria-pressed', String(i === this.index)));
    this.detail.innerHTML = '<div class="drink-copy"><strong>Blendy ' + drink.name + '</strong><span>' + drink.details +
      '</span></div><button type="button" class="button ink" data-add-drink>Add to order <span>' + money(drink.price) + '</span></button>';
  }

  private layer(index: number, art: FlavourArt) {
    const drink = drinks[index];
    const [bottle, f1, f2, f3] = drink.crops;
    const layer = document.createElement('div');
    layer.className = 'drink-layer';
    const surface = document.createElement('div');
    surface.className = 'drink-surface';
    surface.style.backgroundColor = drink.color;
    layer.append(surface);
    const word = document.createElement('div');
    word.className = 'drink-word slice';
    word.style.setProperty('--letters', String(drink.name.length));
    word.textContent = drink.name;
    // Poppins ink width determines how aggressively the large word is fitted.
    const measure = this.measurement ??= document.createElement('canvas').getContext('2d');
    if (measure) {
      measure.font = '700 100px Poppins';
      const ink = measure.measureText(drink.name.toUpperCase()).width / 100;
      word.style.setProperty('--word-em', String(ink));
      if (ink * 445 > 1330) word.classList.add('tight');
    }
    surface.append(word);
    surface.insertAdjacentHTML('beforeend', '<div class="drink-shadows slice"><i></i><i></i><i></i><i></i></div>' +
      '<div class="bottle-field slice">' + sprite('drink-bottle', bottle, 328, art, 0) + '</div>' +
      '<div class="drink-fruit slice">' + sprite('fruit-one drift-a', f1, 236, art, 1) + sprite('fruit-two drift-b', f2, 183, art, 2) +
      sprite('fruit-three drift-c', f3, 208, art, 3) + '</div>' +
      '<div class="drink-corners slice">' + sprite('corner-low', f2, 390, art, 2) + sprite('corner-high', f1, 312, art, 1) + '</div>');
    return layer;
  }

  choose(index: number, direction = index < this.requested ? -1 : 1) {
    index = wrap(index, drinks.length);
    if (index === this.requested && this.scene.childElementCount) return;
    this.requested = index;
    const token = ++this.sequence;
    const ready = this.prepared.get(index);
    if (ready) {
      this.swap(index, ready, direction);
      return;
    }
    this.selector.querySelectorAll('button').forEach((button, i) => {
      button.classList.toggle('pending', i === index);
    });
    void this.prepare(index).then((art) => {
      if (token === this.sequence && this.root.isConnected) this.swap(index, art, direction);
    }).catch(() => {
      if (token !== this.sequence) return;
      this.requested = this.index;
      this.selector.querySelector('.pending')?.classList.remove('pending');
      this.announce('The selected Blendy artwork could not be loaded.');
    });
  }

  private move(direction: number) { this.choose(this.requested + direction, direction); }

  private settleInterruptedWipe() {
    if (!this.wipe) return;
    const { primary, parts } = this.wipe;
    const chosen = Number(primary.currentTime) >= 115 ? this.scene.lastElementChild : this.scene.firstElementChild;
    this.wipe = undefined;
    for (const effect of parts) effect.cancel();
    for (const frame of [...this.scene.children]) if (frame !== chosen) frame.remove();
    this.scene.classList.remove('is-wiping');
  }

  private swap(index: number, art: FlavourArt, direction: number) {
    this.settleInterruptedWipe();
    const old = this.scene.lastElementChild;
    const frame = this.layer(index, art);
    const hadFocus = this.detail.contains(document.activeElement);
    this.scene.append(frame);
    this.index = index;
    this.root.style.setProperty('--room-palette', drinks[index].color);
    this.selector.querySelector('.pending')?.classList.remove('pending');
    this.update();
    if (hadFocus) this.detail.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    this.announce('Blendy ' + drinks[index].name);
    if (motion.matches || !old) {
      old?.remove();
      return;
    }

    // Counter-translating the surface creates the wipe without animating a large clip path.
    this.scene.classList.add('is-wiping');
    const speed = { duration: 500, easing: 'cubic-bezier(.28,.68,.24,1)', fill: 'both' } as const;
    const surface = frame.firstElementChild!;
    const primary = frame.animate([{ transform: 'translateX(' + direction * 100 + '%)' }, { transform: 'none' }], speed);
    const counter = surface.animate([{ transform: 'translateX(' + -direction * 100 + '%)' }, { transform: 'none' }], speed);
    const offsets = [.16, .07, .095, .15, .18];
    const parts = [primary, counter, ...[...frame.querySelectorAll('.slice')].map((node, i) => node.animate(
      [{ transform: 'translateX(' + offsets[i] * direction * this.root.clientWidth + 'px)' }, { transform: 'none' }],
      { duration: 405, delay: i * 14, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'both' },
    ))];
    this.wipe = { primary, parts };
    void primary.finished.then(() => {
      if (this.wipe?.primary !== primary) return;
      this.wipe = undefined;
      old.remove();
      for (const effect of parts) effect.cancel();
      this.scene.classList.remove('is-wiping');
    }, () => {});
  }

  private click = (event: MouseEvent) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button');
    if (!button) return;
    if (button.dataset.drink !== undefined) this.choose(Number(button.dataset.drink));
    if (button.dataset.drinkStep) this.move(Number(button.dataset.drinkStep));
    if (button.hasAttribute('data-add-drink')) this.add(drinks[this.index].id, this.scene.querySelector('.drink-layer:last-child .drink-bottle') ?? this.scene, button);
  };

  private key = (event: KeyboardEvent) => {
    if (!(event.target instanceof Element) || !event.target.closest('.drink-select,.drinks-arrows') ||
        !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    this.move(event.key === 'ArrowLeft' ? -1 : 1);
  };

  dispose() {
    this.sequence++;
    this.settleInterruptedWipe();
    this.layerObserver.disconnect();
    this.inView.disconnect();
    this.sizeObserver.disconnect();
  }
}
