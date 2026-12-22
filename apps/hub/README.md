# Hub (tick-ticker.com)

Static files in `public/`, served by `src/worker.ts`.

## The living movement

The home page opens with an original 3D watch movement that keeps the visitor's time. Scrolling
takes it apart and its five largest wheels become links to the sites.

- `movement/train.js`: tooth counts, positions and angles. 28,800 vibrations an hour, a 15-tooth
  lever escapement, every wheel at its real rate. The balance swings 140 degrees each way, about
  half the real figure, so that it does not blur on screen.
- `movement/shapes.js`, `finish.js`, `scene.js`: geometry, metal and light, all made in code.
- `movement/journey.js`: what happens at each point of the scroll.
- `movement/page.js`: runs it on the page.

`public/movement/movement.js` is the bundle with three.js 0.187.0 (MIT, licence alongside), about
150 kB compressed. It is committed because the hub deploys without a build. After changing
anything in `movement/`:

```bash
pnpm --filter @baromontres/hub build:movement
```

`pnpm --filter @baromontres/hub build` fails if the bundle is out of date.

The bundle loads after the page has finished. Visitors without JavaScript or WebGL 2, or who ask
for reduced motion or less data, get a still picture and the ordinary page. If the 3D version fails after
loading has begun, `mv-off` keeps the first screen in place with the still. If the browser has WebGL 2, those who ask for less motion
or data also get a Play animation button, which starts the 3D version for that visit only. If you change the look
of the watch, replace the still as well (10:08:30, 912 px, yaw -0.14, pitch 0.17):
`still.webp`, the smaller `still-640.avif` and `still-1000.avif` made from it, and the sharing picture `og.jpg`.

The watch is built in short steps (`createMovementGently`) so that a slow phone can still scroll and tap
meanwhile. The film uses `createMovement`, which builds it in one go.

The social video is `promo/movement.html`; see `tools/promo-video/README.md`.
