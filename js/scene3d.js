/* Love Gacha 3D — depth driver.
 *
 * The 3D skin lives in css/3d.css. This small controller only feeds pointer
 * position into CSS custom properties: the cabinet turns to face the finger
 * and the prize card tips like a held collectible. Layout is never read in a
 * pointer handler — everything is coalesced into one requestAnimationFrame
 * that writes five variables. Touch works while dragging; when motion is
 * reduced the variables are cleared and CSS returns to its resting pose.
 */
(function () {
  'use strict';

  var machine = document.getElementById('machine');
  if (!machine) return;
  var reveal = document.getElementById('reveal');
  var reduceQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function reduced() {
    return document.body.classList.contains('reduce-motion') || (reduceQuery && reduceQuery.matches);
  }

  function onPlay() {
    var play = document.getElementById('screenPlay');
    return !!(play && play.classList.contains('is-active'));
  }

  var target = { x: 0, y: 0 };
  var pending = 0;

  function settle() {
    pending = 0;
    if (reduced()) {
      machine.style.removeProperty('--m-rx');
      machine.style.removeProperty('--m-ry');
      if (reveal) {
        reveal.style.removeProperty('--card-rx');
        reveal.style.removeProperty('--card-ry');
      }
      document.documentElement.style.removeProperty('--px');
      document.documentElement.style.removeProperty('--py');
      return;
    }
    /* Look slightly round the cabinet: x turns it left/right, y leans it. */
    var ry = clamp(target.x * 15, -15, 15);
    var rx = clamp(-target.y * 7 + 3, -6, 10);
    machine.style.setProperty('--m-ry', ry.toFixed(2) + 'deg');
    machine.style.setProperty('--m-rx', rx.toFixed(2) + 'deg');
    /* Scene drift (dust motes, floor grid). */
    document.documentElement.style.setProperty('--px', target.x.toFixed(3));
    document.documentElement.style.setProperty('--py', target.y.toFixed(3));
    /* The same gesture tips the prize card — mirrored so it feels pushed. */
    if (reveal) {
      reveal.style.setProperty('--card-ry', clamp(-target.x * 12, -12, 12).toFixed(2) + 'deg');
      reveal.style.setProperty('--card-rx', clamp(target.y * 9, -9, 9).toFixed(2) + 'deg');
    }
  }

  function schedule() {
    if (!pending) pending = requestAnimationFrame(settle);
  }

  window.addEventListener('pointermove', function (ev) {
    if (!onPlay() && !(reveal && reveal.classList.contains('is-open'))) return;
    if (ev.pointerType === 'touch' && ev.buttons === 0) return;
    var w = window.innerWidth || 1;
    var h = window.innerHeight || 1;
    target.x = clamp((ev.clientX / w) * 2 - 1, -1, 1);
    target.y = clamp((ev.clientY / h) * 2 - 1, -1, 1);
    schedule();
  }, { passive: true });

  function rest() {
    target.x = 0;
    target.y = 0;
    schedule();
  }

  window.addEventListener('pointercancel', rest, { passive: true });
  window.addEventListener('blur', rest);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) rest();
  });
  if (reduceQuery) {
    var onChange = function () { if (reduced()) settle(); else rest(); };
    if (reduceQuery.addEventListener) reduceQuery.addEventListener('change', onChange);
    else if (reduceQuery.addListener) reduceQuery.addListener(onChange);
  }
})();
