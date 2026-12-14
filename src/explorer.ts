import { motion } from './motion-preference';
import { artwork, clamp, media } from './assets';
import { arrow, burgers, money, options, wrap } from './menu-data';

type Add = (id: string, quantity: number, mods: string[], art: HTMLElement, button: HTMLElement) => void;
type Announce = (message: string) => void;

export class Menu {
  private index = 0;
  private quantity = 1;
  private revision = 0;
  private readonly mods = new Set<string>();
  private readonly photo: HTMLElement;
  private readonly detail: HTMLElement;
  private readonly rail: HTMLElement;
  private readonly hint: HTMLElement;
  private gesture?: { x: number; y: number; id: number };

  constructor(private root: HTMLElement, private add: Add, private announce: Announce) {
    this.photo = root.querySelector('#burger-photo')!;
    this.detail = root.querySelector('#burger-detail')!;
    this.rail = root.querySelector('#burger-rail')!;
    this.hint = document.createElement('span');
    this.hint.className = 'photo-note';
    this.rail.innerHTML = burgers.map((burger, index) => '<button type="button" data-burger="' + index + '"><span>' +
      burger.short + '</span><small>' + money(burger.price) + '</small></button>').join('');
    root.addEventListener('click', this.click);
    root.addEventListener('change', this.change);
    root.addEventListener('keydown', this.key);
    this.photo.addEventListener('pointerdown', (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      this.gesture = { x: event.clientX, y: event.clientY, id: event.pointerId };
      this.photo.setPointerCapture(event.pointerId);
    });
    this.photo.addEventListener('pointerup', (event) => {
      const start = this.gesture;
      this.gesture = undefined;
      if (!start || start.id !== event.pointerId) return;
      const dx = event.clientX - start.x, dy = event.clientY - start.y;
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.25) this.choose(this.index + (dx < 0 ? 1 : -1));
    });
    this.photo.addEventListener('pointercancel', () => { this.gesture = undefined; });
    root.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse' || motion.matches) return;
      const r = this.photo.getBoundingClientRect();
      if (!r.width || !r.height) return;
      this.photo.style.setProperty('--pan-x', clamp((event.clientX - r.left) / r.width - .5, -.5, .5) * 15 + 'px');
      this.photo.style.setProperty('--pan-y', clamp((event.clientY - r.top) / r.height - .5, -.5, .5) * 10 + 'px');
    });
    root.addEventListener('pointerleave', () => {
      this.photo.style.removeProperty('--pan-x');
      this.photo.style.removeProperty('--pan-y');
    });
    this.choose(0, false);
  }

  choose(index: number, announce = true) {
    const old = this.index;
    this.index = wrap(index, burgers.length);
    this.quantity = 1;
    this.mods.clear();
    const burger = burgers[this.index];
    const dir = index < old ? -1 : 1;
    const revision = ++this.revision;
    this.root.style.setProperty('--menu-color', burger.color);
    this.detail.innerHTML = '<div class="menu-controls"><span class="eyebrow">BURGERS</span><div class="control-arrows">' +
      '<button class="symbol" type="button" data-step="-1" aria-label="Previous burger">' + arrow(true) + '</button>' +
      '<button class="symbol" type="button" data-step="1" aria-label="Next burger">' + arrow() + '</button></div></div>' +
      '<h3 class="burger-name">' + burger.name.split(' ').map((word) => '<span>' + word + '</span>').join(' ') + '</h3>' +
      '<p class="burger-caption">' + burger.caption + '</p><p class="burger-description">' + burger.details + '</p>' +
      '<details class="modifiers"><summary>Customize</summary><fieldset><legend class="sr-only">Adjust your burger</legend>' +
      options.map((option) => '<label><input type="checkbox" value="' + option.id + '"><span>' + option.title + '</span><small>' +
        (option.price ? '+' + money(option.price) : '') + '</small></label>').join('') +
      '</fieldset><button type="button" class="text-button" data-reset-mods>Reset changes</button></details>' +
      '<div class="item-actions"><div class="quantity" aria-label="Burger quantity"><button type="button" data-quantity="-1" aria-label="Decrease burger quantity">−</button>' +
      '<output class="qty">1</output><button type="button" data-quantity="1" aria-label="Increase burger quantity">+</button></div>' +
      '<button class="button primary add" type="button" data-add-burger>Add to order <span class="item-total">' + money(burger.price) + '</span></button></div>';
    this.rail.querySelectorAll<HTMLButtonElement>('button').forEach((item, i) => item.setAttribute('aria-pressed', String(i === this.index)));
    let title = this.photo.querySelector<HTMLElement>('.photo-word');
    if (!title) {
      title = document.createElement('div');
      title.className = 'photo-word';
      title.setAttribute('aria-hidden', 'true');
      this.photo.prepend(title);
    }
    title.textContent = burger.short.toUpperCase();
    this.hint.textContent = burger.id === 'truffle' ? 'Signature burger shown' : '';
    const path = media('item-' + burger.id + '.webp');
    void artwork([path]).then((image) => {
      if (revision !== this.revision) return;
      const existing = this.photo.querySelector<HTMLElement>('.food-shot');
      const shot = document.createElement('div');
      shot.className = 'food-shot';
      image.alt = burger.id === 'truffle' ? 'Signature burger from the Ember & Bun film' : burger.name;
      shot.append(image);
      this.photo.querySelectorAll('.food-shot').forEach((node) => { if (node !== existing) node.remove(); });
      this.photo.append(shot, this.hint);
      if (!motion.matches) {
        const transition = shot.animate([
          { opacity: 0, transform: `translateX(${dir * 5}%) scale(1.045)` },
          { opacity: 1, transform: 'none' },
        ], { duration: 620, easing: 'cubic-bezier(.22,1,.36,1)' });
        existing?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 350, fill: 'forwards' });
        void transition.finished.then(() => existing?.remove(), () => existing?.remove());
      } else existing?.remove();
    }).catch(() => { this.hint.textContent = 'This burger photograph is unavailable.'; this.photo.append(this.hint); });
    if (!motion.matches) {
      title.animate([{ transform: 'translateY(18%)', opacity: .2 }, { transform: 'none', opacity: 1 }], { duration: 660, easing: 'cubic-bezier(.22,1,.36,1)' });
      this.detail.querySelectorAll('.burger-name span').forEach((part, i) => part.animate(
        [{ opacity: 0, transform: 'translateY(100%)' }, { opacity: 1, transform: 'none' }],
        { duration: 430, delay: i * 55, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' },
      ));
    }
    if (announce) {
      const button = this.rail.children[this.index] as HTMLElement;
      const offset = button.offsetLeft + button.offsetWidth / 2 - this.rail.clientWidth / 2;
      this.rail.scrollTo({ left: Math.max(0, offset), behavior: motion.matches ? 'instant' : 'smooth' });
      this.announce(burger.name + ', ' + money(burger.price));
    }
  }

  private update() {
    this.detail.querySelector<HTMLElement>('.qty')!.textContent = String(this.quantity);
    const total = burgers[this.index].price + options.reduce((sum, item) => sum + (this.mods.has(item.id) ? item.price : 0), 0);
    this.detail.querySelector<HTMLElement>('.item-total')!.textContent = money(total * this.quantity);
    this.hint.textContent = this.mods.size || burgers[this.index].id === 'truffle' ? 'Signature burger shown' : '';
  }

  private click = (event: MouseEvent) => {
    const pressed = (event.target as Element).closest<HTMLButtonElement>('button');
    if (!pressed) return;
    if (pressed.dataset.burger !== undefined) this.choose(Number(pressed.dataset.burger));
    if (pressed.dataset.step) {
      const step = pressed.dataset.step;
      this.choose(this.index + Number(step));
      this.detail.querySelector<HTMLElement>('[data-step="' + step + '"]')?.focus({ preventScroll: true });
    }
    if (pressed.dataset.quantity) {
      this.quantity = clamp(this.quantity + Number(pressed.dataset.quantity), 1, 20);
      this.update();
    }
    if (pressed.hasAttribute('data-reset-mods')) {
      this.mods.clear();
      this.detail.querySelectorAll<HTMLInputElement>('input[type=checkbox]').forEach((input) => { input.checked = false; });
      this.update();
    }
    if (pressed.hasAttribute('data-add-burger')) this.add(burgers[this.index].id, this.quantity, [...this.mods], this.photo.querySelector('.food-shot img') ?? this.photo, pressed);
  };

  private change = (event: Event) => {
    const field = event.target;
    if (!(field instanceof HTMLInputElement) || field.type !== 'checkbox') return;
    if (field.checked) this.mods.add(field.value); else this.mods.delete(field.value);
    this.update();
  };

  private key = (event: KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key) || !(event.target instanceof Element) ||
        !event.target.closest('.burger-rail,.control-arrows')) return;
    event.preventDefault();
    this.choose(this.index + (event.key === 'ArrowLeft' ? -1 : 1));
    (this.rail.children[this.index] as HTMLElement).focus({ preventScroll: true });
  };
}
