import {
  Box3, DirectionalLight, Group, GLTFLoader, HemisphereLight, MeshoptDecoder,
  MeshStandardMaterial, PerspectiveCamera, Scene, Vector3, WebGLRenderer,
} from "./vendor/three.min.js?v=2";
import { TOON, createToon } from "./toon.js?v=5";
import { EYES, createEyes } from "./eyes.js?v=10";

// Tune the model from here
const MAX_TURN = 15;     // degrees left and right
const MAX_TILT = 8;      // degrees up and down
const EASE = 4;          // higher follows the mouse faster
const CLAY = "#e4e6df";  // model color
const FRAME = { center: 0.67, height: 0.76 }; // part of the model shown, 0 = bottom, 1 = top

const holder = document.querySelector(".portrait");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const noMouse = matchMedia("(hover: none)");
const radians = (degrees) => (degrees * Math.PI) / 180;
const clamp = (n) => Math.max(-1, Math.min(1, n));

const renderer = new WebGLRenderer({ alpha: true, antialias: true });
const toon = TOON ? createToon(renderer) : null;
const eyes = EYES ? createEyes(holder) : null;
// Ink lines have no other smoothing, so always draw them at double size
renderer.setPixelRatio(toon ? 2 : Math.min(devicePixelRatio, 2));

const scene = new Scene();
const camera = new PerspectiveCamera(25, 1, 0.1, 20);
const pivot = new Group();
scene.add(pivot, new HemisphereLight("#ffffff", "#7d8a82", 1.1));

const key = new DirectionalLight("#ffffff", 2.6);
key.position.set(-2, 2.5, 3);
const rim = new DirectionalLight("#ffffff", 1.2);
rim.position.set(3, 1.5, -2);
scene.add(key, rim);

let model;
let gaze = null; // where the cartoon eyes look

// Returns true while the cartoon eyes are still moving
function paint(seconds = 0) {
  (toon ?? renderer).render(scene, camera);
  return eyes?.update(model, camera, gaze, seconds);
}

// Where the model is heading: -1 to 1 on each axis
const target = { x: 0, y: 0 };
let visible = false;
let ready = false;
let frame = 0;
let last = 0;

function draw(now) {
  frame = 0;
  const seconds = Math.min((now - last) / 1000, 0.05);
  last = now;

  const swaying = noMouse.matches && !reducedMotion.matches;
  if (swaying) {
    target.x = Math.sin(now / 1800) * 0.7;
    gaze = target;
  }

  const turn = radians(target.x * MAX_TURN) - pivot.rotation.y;
  const tilt = radians(target.y * MAX_TILT) - pivot.rotation.x;
  const step = 1 - Math.exp(-EASE * seconds);
  pivot.rotation.y += turn * step;
  pivot.rotation.x += tilt * step;
  const looking = paint(seconds);

  // Stop drawing once the model has settled
  if (swaying || looking || Math.abs(turn) + Math.abs(tilt) > 0.0005) wake();
}

function wake() {
  if (frame || !visible || !ready) return;
  if (performance.now() - last > 100) last = performance.now();
  frame = requestAnimationFrame(draw);
}

function aim(x, y) {
  target.x = x;
  target.y = y;
  wake();
}

function rest() {
  gaze = null;
  aim(0, 0);
}

addEventListener("pointermove", (event) => {
  if (event.pointerType !== "mouse" || reducedMotion.matches) return;
  const box = holder.getBoundingClientRect();
  gaze = { clientX: event.clientX, clientY: event.clientY };
  aim(
    clamp((event.clientX - box.left - box.width / 2) / (innerWidth / 2)),
    clamp((event.clientY - box.top - box.height / 2) / (innerHeight / 2)),
  );
});

document.documentElement.addEventListener("pointerleave", rest);
reducedMotion.addEventListener("change", rest);

// Match the holder's size, backing the camera up if the shoulders would not fit
const size = new Vector3();

function fit() {
  const { clientWidth: width, clientHeight: height } = holder;
  if (!width || !height) return;
  renderer.setSize(width, height);
  toon?.resize(width, height);
  camera.aspect = width / height;
  const shown = Math.max(size.y * FRAME.height, (size.x * 1.15) / camera.aspect);
  camera.position.z = shown / 2 / Math.tan(radians(camera.fov / 2)) + size.z / 2;
  camera.updateProjectionMatrix();
  if (ready) paint();
}

new ResizeObserver(fit).observe(holder);

new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  wake();
}).observe(holder);

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
({ scene: model } = await loader.loadAsync("model/demitri.glb?v=2"));
const material = toon?.material ?? new MeshStandardMaterial({ color: CLAY, roughness: 0.75 });
model.traverse((part) => { if (part.isMesh) part.material = material; });

const box = new Box3().setFromObject(model);
box.getSize(size);
const middle = box.getCenter(new Vector3());
model.position.set(-middle.x, -(box.min.y + size.y * FRAME.center), -middle.z);
pivot.add(model);

holder.append(renderer.domElement);
if (eyes) holder.append(eyes.element);
ready = true;
fit();
holder.classList.add("loaded");
wake();
