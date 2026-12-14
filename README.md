# Ember & Bun

A standalone restaurant microsite with a scroll-controlled burger film, six-item burger explorer, four Blendy smoothies, and a local demo order flow.

## Run locally

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

Vite opens the development server at `http://127.0.0.1:5181/`. For the production build:

```sh
npm run build
npm run preview
```

The preview runs at `http://127.0.0.1:4181/`. The contents of `dist/` can be served by a static HTTP server. The burger menu and smoothie room support direct `#burgers` and `#drinks` links.

## How it works

- Lenis 1.1.13 smooths the page scroll. A slower film playhead follows it with a speed limit and crossfades between shots. The home view holds on the fully assembled burger, and **Play intro** runs the original assembly sequence. MP4Box 0.5.2 demuxes the supplied H.264 clips in a worker, and WebCodecs decodes them. Browsers without that path use bundled 25 fps JPEG frame packs and the same timeline. Reduced motion uses stills and direct section navigation.
- The signature burger lands on the supplied lineup. The burger menu uses editorial crops from that photograph and the held signature frame. Customizations update the bill and ingredient choices while the photography continues to show the signature build.
- A scroll-linked reveal connects the burger menu to the Blendy room. The four flavours use preloaded crops from the supplied sprite sheets and a layered wipe that accepts a new choice while moving. The cart stores quantities and modifiers in local storage and supports a local-only demo confirmation.
- The original asset URLs are recorded in `src/originals.json`. Fonts and their license notices are bundled in `public/media`.

## Verification

The production build and browser checks cover the film chapters and reverse scrolling, mobile layouts, ingredient callouts, burger and smoothie choices, the demo cart, and browser history. Chromium and WebKit were used for desktop and mobile checks. The JPEG frame fallback was exercised with WebCodecs disabled.
