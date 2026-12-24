// Runs the movement on the hub home page: the clock drives the wheels, scrolling drives the
// journey, and the five floating wheels sit over ordinary HTML links.
import { createMovement, createMovementGently } from "./scene.js";
import { journey } from "./journey.js";
import { BEATS_PER_SECOND } from "./train.js";

export { BEATS_PER_SECOND, createMovement, journey };

const secondsToday = () => { const d = new Date(); return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + d.getMilliseconds() / 1000; };

export async function start(track) {
  const pin = track.querySelector(".mv-pin"), canvas = track.querySelector("canvas");
  const hero = track.querySelector(".hero"), nav = track.querySelector(".mv-links");
  const hint = track.querySelector(".mv-scroll");
  const skip = track.querySelector(".mv-hint a");
  const links = [...nav.querySelectorAll("a")];
  const phone = matchMedia("(max-width: 899px)").matches;
  let ratio = Math.min(devicePixelRatio || 1, phone ? 1.75 : 2);
  // The browser can take the graphics away at any time, even while the watch is being built.
  let running = false, lost = false;
  const styled = [hero, hint, nav, skip];
  canvas.addEventListener("webglcontextlost", () => {
    running = false;
    lost = true;
    for (const el of styled) el.removeAttribute("style");
    document.documentElement.classList.add("mv-off");
  });
  const movement = await createMovementGently(canvas, { dpr: ratio, shadow: phone ? 1024 : 2048 });

  let w = 0, h = 0, slots = [];
  const place = () => {
    const o = pin.getBoundingClientRect();
    slots = links.map((a) => {
      const b = a.querySelector(".mv-wheel").getBoundingClientRect();
      return { x: b.left - o.left + b.width / 2, y: b.top - o.top + b.height / 2, r: b.width / 2 };
    });
  };
  const measure = () => {
    w = pin.clientWidth; h = pin.clientHeight;
    place();
    movement.resize(w, h, ratio);
  };

  let progress = 0, tiltX = 0, tiltY = 0, aimX = 0, aimY = 0, last = 0, onScreen = true;
  const extra = [0, 0, 0, 0, 0], speed = [0, 0, 0, 0, 0];
  const target = () => {
    const room = track.offsetHeight - h;
    return room > 0 ? Math.min(1, Math.max(0, -track.getBoundingClientRect().top / room)) : 0;
  };
  const draw = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000 || 0);
    last = now;
    progress += (target() - progress) * (1 - Math.exp(-dt * 9));
    tiltX += (aimX - tiltX) * (1 - Math.exp(-dt * 4));
    tiltY += (aimY - tiltY) * (1 - Math.exp(-dt * 4));
    links.forEach((a, i) => {
      const on = a.matches(":hover, :focus-visible") ? 2.4 : 0;
      speed[i] += (on - speed[i]) * (1 - Math.exp(-dt * 5));
      extra[i] += speed[i] * dt * (i % 2 ? -1 : 1);
    });
    const j = journey(progress, w, h);
    hero.style.opacity = j.text;
    hero.style.visibility = j.text < 0.02 ? "hidden" : "";
    hint.style.opacity = j.text;
    hint.style.visibility = j.text < 0.02 ? "hidden" : "";
    nav.style.opacity = j.labels;
    skip.style.opacity = 1 - j.labels; // no longer needed once the links are here
    skip.style.visibility = j.labels > 0.98 ? "hidden" : "";
    nav.classList.toggle("is-live", j.labels > 0.5);
    movement.render({ ...j, yaw: j.yaw + tiltX, pitch: j.pitch + tiltY, seconds: secondsToday(), slots, extra });
  };

  // Drop the resolution once if the device cannot keep up.
  let frames = 0, since = 0;
  const loop = (now) => {
    if (!running) return;
    draw(now);
    if (frames === 0) since = now;
    if (++frames === 90 && (now - since) / 89 > 24 && ratio > 1) { ratio = 1; measure(); }
    requestAnimationFrame(loop);
  };
  const update = () => {
    const should = onScreen && !lost && !document.hidden;
    if (should && !running) { running = true; last = performance.now(); frames = 0; requestAnimationFrame(loop); }
    if (!should) running = false;
  };

  await movement.ready();
  if (lost) return;
  measure();
  progress = target();
  draw(performance.now());
  track.classList.add("is-ready");

  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; update(); }).observe(pin);
  document.addEventListener("visibilitychange", update);
  new ResizeObserver(measure).observe(pin);
  new ResizeObserver(place).observe(nav); // the links move when the cookie notice opens or closes
  document.fonts?.ready.then(measure);
  if (matchMedia("(pointer: fine)").matches)
    pin.addEventListener("pointermove", (e) => { aimX = (e.clientX / w - 0.5) * 0.16; aimY = (e.clientY / h - 0.5) * 0.12; }, { passive: true });
  // Tabbing to a wheel that is not on show yet brings the page to it.
  nav.addEventListener("focusin", () => {
    if (target() < 0.93) scrollTo({ top: track.getBoundingClientRect().top + scrollY + (track.offsetHeight - h) * 0.97, behavior: "instant" });
  });
  // The cue is also a button: it plays the journey through to the links.
  hint.addEventListener("click", () => scrollTo({ top: track.getBoundingClientRect().top + scrollY + (track.offsetHeight - h) * 0.97, behavior: "smooth" }));
  update();
}
