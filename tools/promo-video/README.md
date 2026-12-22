# Promo videos

Renders a page to a social video, frame by frame from a fixed clock, with the Google Chrome
already on the machine and `ffmpeg`. No packages to install; needs Node 22 or later.

```bash
# Living movement, vertical (swap the size for 1920x1080)
node tools/promo-video/render.mjs --root apps/hub/public --mount /promo/=apps/hub/promo \
  --page /promo/movement.html --size 1080x1920 --out movement-1080x1920.mp4

# A few stills instead of the whole film
node tools/promo-video/render.mjs --root apps/hub/public --mount /promo/=apps/hub/promo \
  --page /promo/movement.html --size 1080x1920 --stills 2,10,18,30 --dir stills
```

`--frames <folder>` keeps the frames, so an interrupted render carries on where it stopped.
`--workers` sets how many browsers draw at once (default 3).

A scene page sets `window.promo = { duration, fps, seek(seconds), sounds, acoustics }`. `seek` draws one
instant and depends on nothing else. `sounds` is a list of events for `sound.mjs`, which makes
the ticks, bells and gavel in code; no recordings are used. `acoustics` is optional: `room` sets the echo
(0 is dry), `drive` the limiter and `level` the peak. `--resound film.mp4` redoes the sound of a finished film
without drawing it again.

Do not commit rendered videos, or any scene data containing list prices: this repository is
public and the price pages are not switched on.
