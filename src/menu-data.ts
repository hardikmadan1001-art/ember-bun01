import { media } from './assets';

export const burgers = [
  { id: 'classic', short: 'Classic', name: 'The Classic', caption: 'The one that started it.', price: 1150, color: '#8e5425',
    details: 'Smashed beef, American cheese, pickles and house sauce on toasted brioche.', tag: [.0993, .479] },
  { id: 'bacon', short: 'Bacon', name: 'Bacon Double', caption: 'Crisp at every corner.', price: 1480, color: '#8e4130',
    details: 'Two smashed patties with crisp bacon, smoked cheddar and red onion.', tag: [.268, .421] },
  { id: 'truffle', short: 'Truffle', name: 'Truffle Smash', caption: 'Rich, savoury, and unapologetic.', price: 1590, color: '#805434',
    details: 'Smashed beef, mushrooms, melted Swiss and truffle-style aioli on brioche.', tag: [.4174, .495] },
  { id: 'chicken', short: 'Chicken', name: 'Crispy Chicken', caption: 'That first crunch.', price: 1290, color: '#a45f25',
    details: 'Crunchy chicken, greens, pickles and a creamy pepper sauce on a toasted bun.', tag: [.568, .321] },
  { id: 'fire', short: 'Fire', name: 'Fire Smash', caption: 'A little heat. A lot of crunch.', price: 1390, color: '#a04032',
    details: 'Smashed beef, jalapeños, cheddar and a smoky chilli sauce.', tag: [.720, .509] },
  { id: 'garden', short: 'Garden', name: 'Garden Stack', caption: 'Bright, crisp, stacked high.', price: 1280, color: '#6b713d',
    details: 'A vegetable patty, leaf lettuce, tomato, red onion and house dressing.', tag: [.8917, .396] },
] as const;

export const drinks = [
  { id: 'berry', name: 'Berry', color: '#C2B0DC', details: 'Blueberry, raspberry and blackberry.', price: 580,
    crops: [[233,60,598,917],[1209,272,569,573],[265,1230,579,572],[1192,1192,626,641]] },
  { id: 'kiwi', name: 'Kiwi', color: '#B4D58A', details: 'Kiwi, apple, lime and green tea.', price: 580,
    crops: [[217,90,610,874],[1204,257,619,601],[250,1197,619,522],[1200,1186,633,650]] },
  { id: 'banana', name: 'Banana', color: '#F3DA8A', details: 'A mellow, creamy banana blend.', price: 560,
    crops: [[194,76,579,873],[1205,228,596,597],[230,1181,624,648],[1193,1182,646,659]] },
  { id: 'strawberry', name: 'Strawberry', color: '#F2AFC0', details: 'A bright strawberry blend.', price: 580,
    crops: [[226,88,594,887],[1190,216,561,653],[257,1168,604,662],[1240,1169,632,686]] },
] as const;

export const ingredients = [
  ['Toasted brioche', 'A glossy, sesame-topped bun with a lightly toasted cut face.'],
  ['House sauce', 'A tangy, creamy house-style sauce made to coat each layer.'],
  ['Double smash', 'Two patties pressed on a hot griddle for lacy, crisp edges.'],
  ['Pickles', 'Ridged slices cut through the richness with a sharp, briny crunch.'],
];
export const options = [
  { id: 'extra-cheese', title: 'Extra cheese', price: 150 },
  { id: 'no-pickles', title: 'No pickles', price: 0 },
  { id: 'sauce-side', title: 'Sauce on the side', price: 0 },
] as const;

export const products = [
  ...burgers.map((burger) => ({ id: burger.id, name: burger.name, price: burger.price, kind: 'burger' as const, art: media('item-' + burger.id + '.webp') })),
  ...drinks.map((drink) => ({ id: drink.id, name: 'Blendy ' + drink.name, price: drink.price, kind: 'drink' as const, art: media('blendy/' + drink.id + '-0.webp') })),
];
export type Product = typeof products[number];
export const productsById = new Map<string, Product>(products.map((product) => [product.id, product]));
export const money = (value: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value / 100);
export const wrap = (index: number, length: number) => (index % length + length) % length;
export const arrow = (left = false) => '<svg viewBox="0 0 24 24" aria-hidden="true"' + (left ? ' class="rotate"' : '') +
  '><path d="M4 12h15m-6-6 6 6-6 6"/></svg>';
