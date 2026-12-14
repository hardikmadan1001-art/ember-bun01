import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import './style.css';
import { motion } from './motion-preference';
import { clamp, inOutCubic, segment, smooth } from './assets';
import { filmWheel } from './playhead';
import { Cart } from './cart';
import { cartArtwork } from './cart-art';
import { Drinks } from './drinks';
import { Menu } from './explorer';
import { Film } from './film';
import { burgers, ingredients, productsById, type Product } from './menu-data';

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const story = $('#story');
const live = $('#live');
const nav = $('#header');
const dialog = $<HTMLDialogElement>('#site-dialog');
const count = $('.cart-count');
const cartButton = $('.cart-toggle');
const toast = $('#toast');
let timer = 0;
let restoreFocus: HTMLElement | undefined;
let mode: 'nav' | 'cart' | 'review' | 'confirmed' | 'ingredient' | undefined;
let smoothScroll: Lenis | undefined;
let raf = 0;

function initScroll() {
  smoothScroll?.destroy();
  smoothScroll = motion.matches ? undefined : new Lenis({
    lerp: .092,
    smoothWheel: true, syncTouch: false,
    prevent: (node) => node.matches('dialog, [data-lenis-prevent]'),
    virtualScroll: (input) => {
      if (input.event.type !== 'wheel' || (input.event as WheelEvent).ctrlKey) return true;
      const rect = story.getBoundingClientRect();
      if (rect.top <= 2 && rect.bottom > innerHeight + 2) input.deltaY = filmWheel(input.deltaY);
      return true;
    },
  });
  if (dialog.open) smoothScroll?.stop();
}

function go(target: number, immediate = false) {
  if (smoothScroll) smoothScroll.scrollTo(target, {
    immediate, force: true,
    duration: clamp(.58 + Math.abs(target - scrollY) / 4200, .58, 1.28),
    easing: inOutCubic,
  });
  else window.scrollTo({ top: target, behavior: 'instant' });
}

function progress(value: number, immediate = false) {
  const stage = story.querySelector<HTMLElement>('.film-stage')!;
  const top = scrollY + story.getBoundingClientRect().top;
  go(top + (story.offsetHeight - stage.offsetHeight) * value, immediate);
}

function section(hash: string, history = true, immediate = false) {
  if (!['#top', '#burgers', '#drinks'].includes(hash)) return;
  const target = $(hash);
  if (dialog.open) { dialog.close(); smoothScroll?.start(); }
  if (history && location.hash !== hash) window.history.pushState(null, '', hash);
  const offset = hash === '#top' ? 0 : nav.offsetHeight;
  go(window.scrollY + target.getBoundingClientRect().top - offset, immediate);
  if (history && hash !== '#top') target.querySelector<HTMLElement>('h2[tabindex]')?.focus({ preventScroll: true });
}

function notify(text: string) {
  clearTimeout(timer);
  toast.textContent = text;
  toast.hidden = false;
  timer = window.setTimeout(() => { toast.hidden = true; }, 2900);
}

function animateAdd(product: Product, art: HTMLElement, button: HTMLElement) {
  if (motion.matches) return;
  const start = art.getBoundingClientRect();
  const end = cartButton.getBoundingClientRect();
  const buttonRect = button.getBoundingClientRect();
  const valid = start.width > 8 && start.height > 8;
  const x = valid ? start.left + start.width / 2 : buttonRect.left + buttonRect.width / 2;
  const y = valid ? start.top + start.height / 2 : buttonRect.top + buttonRect.height / 2;
  const destX = end.left + end.width / 2, destY = end.top + end.height / 2;
  const controlX = (x + destX) / 2 + (destX - x) * .1, controlY = Math.min(y, destY) - 160;
  const fly = document.createElement('span');
  fly.className = 'cart-flight';
  fly.setAttribute('aria-hidden', 'true');
  const thumbnail = cartArtwork(product);
  thumbnail.addEventListener('error', () => fly.remove(), { once: true });
  fly.append(thumbnail);
  document.body.append(fly);
  const steps = Array.from({ length: 19 }, (_, index) => {
    const t = index / 18, r = 1 - t;
    const atX = r * r * x + 2 * r * t * controlX + t * t * destX;
    const atY = r * r * y + 2 * r * t * controlY + t * t * destY;
    return { transform: `translate(${atX - 39}px,${atY - 39}px) scale(${1 - .9 * t}) rotate(${-18 * t}deg)`, opacity: t > .92 ? (1 - t) / .08 : 1, offset: t };
  });
  const animation = fly.animate(steps, { duration: 950, easing: 'cubic-bezier(.45,0,.35,1)', fill: 'both' });
  void animation.finished.then(() => fly.remove(), () => fly.remove());
  count.animate([{ scale: 1 }, { scale: 1.35 }, { scale: 1 }], { duration: 460, easing: 'ease-out' });
}

function updateBadge() {
  count.textContent = String(cart.count);
  cartButton.setAttribute('aria-label', 'Open cart, ' + cart.count + (cart.count === 1 ? ' item' : ' items'));
}

function show(title: string, content: string, next: NonNullable<typeof mode>, keepFocus = '') {
  if (!dialog.open) {
    restoreFocus = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    dialog.dataset.variant = next;
    dialog.showModal();
    smoothScroll?.stop();
  }
  mode = next;
  dialog.dataset.variant = next;
  dialog.innerHTML = '<div class="dialog-head"><h2 id="dialog-title">' + title + '</h2>' +
    '<button type="button" class="symbol dialog-close" data-action="close" aria-label="Close dialog">×</button></div><div class="dialog-body">' + content + '</div>';
  const focus = keepFocus && dialog.querySelector<HTMLElement>(keepFocus) || dialog.querySelector<HTMLElement>('.dialog-close');
  focus?.focus({ preventScroll: true });
}

function showCart(view: 'cart' | 'review' = 'cart', focus = '') {
  show(view === 'cart' ? 'Your order' : 'Review your order', cart.view(view), view, focus);
}

function add(id: string, quantity: number, mods: string[], art: HTMLElement, button: HTMLElement) {
  const product = productsById.get(id);
  if (!product) return;
  cart.add(id, quantity, mods);
  animateAdd(product, art, button);
  notify(quantity + ' × ' + product.name + ' added to your cart.');
}

initScroll();
const cart = new Cart(updateBadge);
updateBadge();
const burgerSection = $('#burgers');
const menu = new Menu(burgerSection, add, (message) => { live.textContent = message; });
const drinkSection = $('#drinks');
const drinkRoom = new Drinks(drinkSection, (id, art, button) => add(id, 1, [], art, button), (message) => { live.textContent = message; });
$('#plate-tags').innerHTML = burgers.map((burger, index) => '<button type="button" data-lineup="' + index +
  '" style="--tag-x:' + burger.tag[0] + ';--tag-y:' + burger.tag[1] + '">' + burger.short + '</button>').join('');
const film = new Film(story, progress);
let previousMenuReveal = -1;
let previousArrival = -1;
function revealSections() {
  const view = innerHeight;
  const menuTop = burgerSection.getBoundingClientRect().top;
  const roomTop = drinkSection.getBoundingClientRect().top;
  const menuReveal = motion.matches ? 1 : smooth(segment(menuTop, view * .94, view * .31));
  const arrival = motion.matches ? 1 : clamp((view - roomTop) / Math.max(1, view - nav.offsetHeight));
  if (Math.abs(menuReveal - previousMenuReveal) >= .001) {
    previousMenuReveal = menuReveal;
    burgerSection.style.setProperty('--menu-arrival', String(menuReveal));
  }
  if (Math.abs(arrival - previousArrival) < .001) return;
  previousArrival = arrival;
  const roomReveal = smooth(segment(arrival, .20, 1));
  drinkSection.style.setProperty('--room-reveal', String(roomReveal));
  drinkSection.style.setProperty('--room-tint', String(smooth(segment(arrival, .04, .71))));
  drinkSection.style.setProperty('--room-seam', String(1 - smooth(segment(arrival, .79, 1))));
  burgerSection.style.setProperty('--room-nearby', String(smooth(segment(arrival, 0, .55))));
}
function tick(now: number) {
  raf = 0;
  if (document.hidden) return;
  smoothScroll?.raf(now);
  film.tick(now);
  revealSections();
  raf = requestAnimationFrame(tick);
}
raf = requestAnimationFrame(tick);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
  else if (!raf) raf = requestAnimationFrame(tick);
});
window.addEventListener('pagehide', (event) => {
  if (event.persisted) return;
  cancelAnimationFrame(raf);
  smoothScroll?.destroy();
  film.dispose();
  drinkRoom.dispose();
});
motion.addEventListener('change', initScroll);

document.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return;
  const anchor = event.target.closest<HTMLAnchorElement>('a[href^="#"]');
  if (anchor && !event.altKey && !event.metaKey && !event.shiftKey && !event.ctrlKey && event.button === 0) {
    event.preventDefault();
    section(anchor.hash);
    return;
  }
  const button = event.target.closest<HTMLButtonElement>('button');
  if (!button) {
    if (event.target === dialog) dialog.close();
    return;
  }
  if (button.dataset.progress !== undefined) progress(Number(button.dataset.progress));
  if (button.dataset.lineup !== undefined) { menu.choose(Number(button.dataset.lineup)); section('#burgers'); }
  if (button.dataset.ingredient !== undefined) {
    const [name, description] = ingredients[Number(button.dataset.ingredient)];
    show(name, '<p>' + description + '</p>', 'ingredient');
  }
  if (button.dataset.line !== undefined) {
    const index = Number(button.dataset.line), delta = Number(button.dataset.delta);
    cart.change(index, delta);
    showCart('cart', '[data-line="' + index + '"][data-delta="' + delta + '"]');
  }
  if (button.dataset.remove !== undefined) {
    cart.remove(Number(button.dataset.remove));
    showCart();
  }
  switch (button.dataset.action) {
    case 'nav':
      show('Explore Ember & Bun', '<nav class="menu-dialog-nav"><a href="#top">The film</a><a href="#burgers">Burgers</a><a href="#drinks">Drinks</a></nav>', 'nav');
      break;
    case 'cart': showCart(); break;
    case 'review': showCart('review'); break;
    case 'confirm':
      if (!cart.count || mode !== 'review') return;
      cart.clear();
      show('Demo order complete', '<p>Your selections have been reviewed. You can return to the menu to build another order.</p><a class="button primary" href="#burgers">Back to menu</a>', 'confirmed');
      break;
    case 'close': dialog.close(); break;
    case 'replay': button.textContent = 'Replay intro'; film.play(); break;
  }
});
dialog.addEventListener('close', () => {
  mode = undefined;
  smoothScroll?.start();
  if (document.activeElement === document.body || dialog.contains(document.activeElement)) restoreFocus?.focus({ preventScroll: true });
  restoreFocus = undefined;
});

const syncLocation = () => section(location.hash || '#top', false, true);
window.addEventListener('popstate', syncLocation);
window.addEventListener('hashchange', syncLocation);
if (location.hash) {
  requestAnimationFrame(() => { syncLocation(); void document.fonts.ready.then(syncLocation); });
}
