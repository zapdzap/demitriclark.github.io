import { Vector3 } from "./vendor/three.min.js?v=2";

// Switches
export const EYES = true; // false removes the cartoon eyes
const BLINK = true;       // false keeps the eyes open
const SIDEWAYS = true;  // true turns the ovals on their side, so they are wide instead of tall

// Controls: 1 is the default for all of these
const EYE_SIZE = 0.9    // how big the eyes are: 1.5 is 50% bigger, 0.5 is half the size
const EYE_SPACING = 0.95; // how far apart they are: 1.2 is 20% wider, 0.8 is 20% closer
const EYE_OVAL = 0.5;    // their shape: 1 is the full oval, 0 is a perfect circle, 0.5 is halfway
const EYE_THIN = 0.875;      // how thin they are: 1 is the full thickness, 0 is a very thin slit

// Fine details (sizes and positions are fractions of the model's height)
const LOOK = {
  left: [0.013, 0.862, 0.112],  // where each eye sits: across, up, forward
  right: [0.077, 0.861, 0.102],
  width: 0.052,
  height: 0.084,
  iris: 0.62,   // iris size compared with the eye's short side
  reach: 180,   // how far away the cursor is, in pixels, when the pupils reach the edge
  ease: 14,     // higher follows the cursor faster
  blinkEvery: [5, 12],  // random wait between blinks, in seconds [shortest, longest]
  blinkLength: 500,     // how long one blink takes, in milliseconds
  squish: 0.2,          // how much the eyes squash and puff up in a blink: 0 is none
  doubleBlink: 0.15,    // chance of blinking twice in a row: 0 is never, 1 is always
};

// Each eye is drawn 100 units across its short side at full thickness, then scaled to fit the model
const LONG = 100 * (1 + (LOOK.height / LOOK.width - 1) * EYE_OVAL);
const SHORT = 100 * (0.05 + 0.95 * EYE_THIN);
const WIDE = SIDEWAYS ? LONG : SHORT;
const TALL = SIDEWAYS ? SHORT : LONG;

// Wide eyes move apart by their extra width, so the gap between them stays the same
const GAP = Math.hypot(...LOOK.left.map((value, i) => value - LOOK.right[i]));
const APART = EYE_SPACING * (1 + (Math.max(WIDE / 100 - 1, 0) * LOOK.width) / GAP);

// Move an eye away from or towards the point halfway between the two
const spread = (spot, other) => spot.map((value, i) => {
  const middle = (value + other[i]) / 2;
  return middle + (value - middle) * APART;
});
const SPOTS = [spread(LOOK.left, LOOK.right), spread(LOOK.right, LOOK.left)];

const IRIS = 50 * LOOK.iris;
const ROOM = { x: Math.max(WIDE / 2 - IRIS - 5, 0), y: Math.max(TALL / 2 - IRIS - 9, 0) }; // how far the pupils can move

// The eyelid waits above the eye and drops down over it. Its curve flattens as the eye gets thinner.
const CURVE = Math.min(TALL / 100, 1);
const LID_SIDE = TALL / 2 - 26 * CURVE;
const LIFT = TALL + 20;
const LID = `M${-WIDE / 2 - 10} ${-TALL / 2 - 20} H${WIDE / 2 + 10} V${LID_SIDE} Q0 ${TALL / 2 + 10 * CURVE} ${-WIDE / 2 - 10} ${LID_SIDE} Z`;

const eye = (id) => `
  <g class="eye"><g class="body">
    <clipPath id="${id}"><ellipse rx="${WIDE / 2}" ry="${TALL / 2}"/></clipPath>
    <ellipse rx="${WIDE / 2}" ry="${TALL / 2}" fill="url(#eye-white)"/>
    <g clip-path="url(#${id})">
      <g class="pupil">
        <circle r="${IRIS}" fill="url(#eye-iris)"/>
        <circle r="${IRIS * 0.55}" fill="#08090a"/>
        <circle cx="${IRIS * -0.3}" cy="${IRIS * -0.36}" r="${IRIS * 0.2}" fill="#fff"/>
      </g>
      <path class="lid" d="${LID}" fill="url(#eye-lid)" stroke="#3a3c40" stroke-width="5" transform="translate(0 ${-LIFT})"/>
    </g>
  </g></g>`;

export function createEyes(holder) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.innerHTML = `
    <defs>
      <radialGradient id="eye-white">
        <stop offset="0.6" stop-color="#fff"/>
        <stop offset="0.88" stop-color="#e9eaee"/>
        <stop offset="1" stop-color="#a9acb5"/>
      </radialGradient>
      <radialGradient id="eye-iris" cy="0.65">
        <stop offset="0.35" stop-color="#5a5d61"/>
        <stop offset="0.8" stop-color="#3a3c40"/>
        <stop offset="1" stop-color="#1f2023"/>
      </radialGradient>
      <radialGradient id="eye-lid" cy="0.55">
        <stop offset="0.5" stop-color="#e4e6df"/>
        <stop offset="1" stop-color="#b4b8b0"/>
      </radialGradient>
    </defs>
    ${eye("eye-left")}${eye("eye-right")}`;

  const eyes = [...svg.querySelectorAll(".eye")].map((shape, i) => ({
    shape,
    pupil: shape.querySelector(".pupil"),
    anchor: new Vector3(...SPOTS[i]),
    x: 0,
    y: 0,
  }));
  const point = new Vector3();

  if (BLINK) scheduleBlinks(svg.querySelectorAll(".lid"), svg.querySelectorAll(".body"));

  return {
    element: svg,

    // Keep the eyes on the face and move the pupils towards the gaze.
    // gaze is { clientX, clientY }, { x, y } from -1 to 1, or null for straight ahead.
    // Returns true while the pupils are still moving.
    update(model, camera, gaze, seconds) {
      const box = holder.getBoundingClientRect();
      const step = 1 - Math.exp(-LOOK.ease * seconds);
      let moving = false;

      for (const eye of eyes) {
        model.localToWorld(point.copy(eye.anchor));
        const distance = camera.position.z - point.z;
        const perUnit = box.height / (2 * distance * Math.tan((camera.fov * Math.PI) / 360));
        point.project(camera);
        const left = ((point.x + 1) / 2) * box.width;
        const top = ((1 - point.y) / 2) * box.height;
        const scale = (LOOK.width * EYE_SIZE * perUnit) / 100;
        eye.shape.setAttribute("transform", `translate(${left} ${top}) scale(${scale})`);

        let x = gaze?.x ?? 0;
        let y = gaze?.y ?? 0;
        if (gaze && "clientX" in gaze) {
          x = (gaze.clientX - box.left - left) / LOOK.reach;
          y = (gaze.clientY - box.top - top) / LOOK.reach;
        }
        const far = Math.max(1, Math.hypot(x, y));
        const dx = x / far - eye.x;
        const dy = y / far - eye.y;
        eye.x += dx * step;
        eye.y += dy * step;
        eye.pupil.setAttribute("transform", `translate(${eye.x * ROOM.x} ${eye.y * ROOM.y})`);
        moving ||= Math.abs(dx) + Math.abs(dy) > 0.005;
      }
      return moving;
    },
  };
}

function scheduleBlinks(lids, bodies) {
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const open = `translate(0px, ${-LIFT}px)`;
  const closed = "translate(0px, 0px)";
  const flat = `scale(${1 + LOOK.squish * 0.7}, ${1 - LOOK.squish})`;
  const puffed = `scale(${1 + LOOK.squish * 0.3}, ${1 + LOOK.squish * 0.6})`;

  function blink() {
    if (!reducedMotion.matches && !document.hidden) {
      const iterations = Math.random() < LOOK.doubleBlink ? 2 : 1;
      const timing = { duration: LOOK.blinkLength, iterations };
      lids.forEach((lid) => lid.animate([
        { transform: open, easing: "ease-in" },
        { transform: closed, offset: 0.35 },
        { transform: closed, offset: 0.45, easing: "ease-out" },
        { transform: open, offset: 0.75 },
        { transform: open },
      ], timing));
      // Squash flat as the lids close, puff up as they open, then settle
      bodies.forEach((body) => body.animate([
        { transform: "scale(1, 1)", easing: "ease-in" },
        { transform: flat, offset: 0.35 },
        { transform: flat, offset: 0.45, easing: "ease-out" },
        { transform: puffed, offset: 0.75, easing: "ease-in-out" },
        { transform: "scale(1, 1)" },
      ], timing));
    }
    wait();
  }

  function wait() {
    const [shortest, longest] = LOOK.blinkEvery;
    setTimeout(blink, (shortest + Math.random() * (longest - shortest)) * 1000);
  }

  wait();
}
