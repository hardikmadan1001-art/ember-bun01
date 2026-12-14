import { options, productsById, money } from './menu-data';

export interface Line { id: string; mods: string[]; quantity: number }
const key = 'ember-bun-cart-v1';
const maximum = 99;
const optionById = new Map<string, typeof options[number]>(options.map((option) => [option.id, option]));
const normalize = (id: string, mods: string[]) => productsById.get(id)?.kind === 'burger'
  ? [...new Set(mods.filter((item) => optionById.has(item)))].sort() : [];
const same = (row: Line, id: string, mods: string[]) => row.id === id && row.mods.join() === mods.join();
export const price = (row: Line) => productsById.get(row.id)!.price + row.mods.reduce((sum, id) => sum + (optionById.get(id)?.price ?? 0), 0);
const amount = (quantity: number) => Math.max(1, Math.min(maximum, Math.floor(quantity)));

export class Cart {
  private rows: Line[] = [];

  constructor(private update: () => void) {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
      if (Array.isArray(saved)) saved.forEach((row) => {
        if (row && productsById.has(row.id) && Number.isFinite(row.quantity) && row.quantity >= 1) {
          const mods = normalize(row.id, Array.isArray(row.mods) ? row.mods : []);
          this.merge(row.id, mods, amount(row.quantity));
        }
      });
    } catch { /* A malformed or inaccessible cart starts empty. */ }
  }

  private merge(id: string, mods: string[], quantity: number) {
    const existing = this.rows.find((row) => same(row, id, mods));
    if (existing) existing.quantity = amount(existing.quantity + quantity);
    else this.rows.push({ id, mods, quantity });
  }

  get count() { return this.rows.reduce((sum, row) => sum + row.quantity, 0); }
  get subtotal() { return this.rows.reduce((sum, row) => sum + price(row) * row.quantity, 0); }

  add(id: string, quantity: number, mods: string[] = []) {
    if (!productsById.has(id) || !Number.isFinite(quantity) || quantity < 1) return;
    this.merge(id, normalize(id, mods), quantity);
    this.changed();
  }

  change(index: number, delta: number) {
    const row = this.rows[index];
    if (!row) return;
    if (row.quantity + delta < 1) this.rows.splice(index, 1);
    else row.quantity = amount(row.quantity + delta);
    this.changed();
  }

  remove(index: number) { if (this.rows[index]) this.rows.splice(index, 1); this.changed(); }
  clear() { this.rows = []; this.changed(); }

  private changed() {
    try { localStorage.setItem(key, JSON.stringify(this.rows)); } catch { /* The current session remains usable. */ }
    this.update();
  }

  view(mode: 'cart' | 'review') {
    if (!this.rows.length) return '<p class="empty-cart">Your cart is empty.</p><a class="button primary" href="#burgers">Explore the menu</a>';
    const items = this.rows.map((row, i) => {
      const product = productsById.get(row.id)!;
      const modifiers = row.mods.map((id) => optionById.get(id)!.title).join(' · ');
      return '<li class="cart-line"><div><strong>' + product.name + '</strong>' +
        (modifiers ? '<small>' + modifiers + '</small>' : '') +
        (mode === 'cart' ? '<div class="line-options"><button type="button" data-delta="-1" data-line="' + i + '" aria-label="Decrease ' + product.name + '">−</button>' +
          '<span>' + row.quantity + '</span><button type="button" data-delta="1" data-line="' + i + '" aria-label="Increase ' + product.name + '">+</button>' +
          '<button class="remove" type="button" data-remove="' + i + '" aria-label="Remove ' + product.name + '">Remove</button></div>'
          : '<small>Quantity ' + row.quantity + '</small>') + '</div><span>' + money(price(row) * row.quantity) + '</span></li>';
    }).join('');
    return '<ul class="cart-lines">' + items + '</ul><div class="cart-total"><span>Subtotal</span><strong>' + money(this.subtotal) +
      '</strong></div><p class="demo-note">Demo order. No payment or contact details are collected.</p>' +
      (mode === 'cart' ? '<button type="button" class="button primary wide" data-action="review">Review demo order</button>'
        : '<div class="review-actions"><button type="button" class="button outline" data-action="cart">Back to cart</button><button type="button" class="button primary" data-action="confirm">Confirm demo order</button></div>');
  }
}
