import {
  HalfFloatType, Mesh, NoBlending, PlaneGeometry, ShaderMaterial, WebGLRenderTarget,
} from "./vendor/three.min.js?v=2";

// Switches
export const TOON = true;  // false shows the plain clay model
const GRADIENT = true;     // false keeps the bottom opacity all the way up

// Tune the toon look from here (sizes are in CSS pixels)
const LOOK = {
  // Opacity at the [bottom, top] of the gradient: 0 is invisible, 1 is solid
  hatchOpacity: [0.3, 0.1],
  lineOpacity: [0.01, 0],

  // Where the gradient [starts, ends]: 0 is the bottom of the model area, 1 is the top
  fade: [0.3, 0.95],

  line: 2,             // thickness of the outer outline
  creases: 0.12,       // lower draws more lines inside the shape
  hatchGap: 7,         // distance between shadow stripes
  shadowStart: 0.5,    // light level where stripes begin
  shadowFull: 0.05,    // light level where stripes are thickest
  light: [-0.75, 0.5, 0.55], // left/right, up/down, front/back
};

// Pass 1 stores which way each pixel faces and how far away it is
const surface = new ShaderMaterial({
  vertexShader: `
    varying vec3 vNormal;
    varying float vDepth;
    void main() {
      vec4 p = modelViewMatrix * vec4(position, 1.0);
      vNormal = normalMatrix * normal;
      vDepth = -p.z;
      gl_Position = projectionMatrix * p;
    }`,
  fragmentShader: `
    varying vec3 vNormal;
    varying float vDepth;
    void main() { gl_FragColor = vec4(normalize(vNormal), vDepth); }`,
  blending: NoBlending,
});

// Pass 2 turns that into clay shading, shadow stripes and ink lines
const ink = new ShaderMaterial({
  uniforms: {
    map: { value: null },
    ratio: { value: 1 },
    line: { value: LOOK.line },
    creases: { value: LOOK.creases },
    gradient: { value: GRADIENT ? 1 : 0 },
    hatchOpacity: { value: LOOK.hatchOpacity },
    lineOpacity: { value: LOOK.lineOpacity },
    fade: { value: LOOK.fade },
    gap: { value: LOOK.hatchGap },
    shadow: { value: [LOOK.shadowFull, LOOK.shadowStart] },
    light: { value: LOOK.light },
  },
  vertexShader: `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `
    uniform sampler2D map;
    uniform float ratio, line, creases, gap, gradient;
    uniform vec2 shadow, fade, hatchOpacity, lineOpacity;
    uniform vec3 light;

    vec4 at(vec2 offset) {
      ivec2 p = ivec2(gl_FragCoord.xy + offset);
      return texelFetch(map, clamp(p, ivec2(0), textureSize(map, 0) - 1), 0);
    }

    void main() {
      vec4 here = at(vec2(0.0));
      if (here.a == 0.0) { gl_FragColor = vec4(0.0); return; }

      float r = max(1.0, floor(line * ratio * 0.5 + 0.5));
      float outline = min(
        min(at(vec2(-r, 0.0)).a, at(vec2(r, 0.0)).a),
        min(at(vec2(0.0, -r)).a, at(vec2(0.0, r)).a)) == 0.0 ? 1.0 : 0.0;

      // Lines inside the shape stay thin so the hair does not fill in
      vec4 a = at(vec2(-1.0, 0.0)), b = at(vec2(1.0, 0.0));
      vec4 c = at(vec2(0.0, -1.0)), d = at(vec2(0.0, 1.0));
      float bend = max(1.0 - dot(a.xyz, b.xyz), 1.0 - dot(c.xyz, d.xyz));
      float step_ = max(abs(a.a + b.a - 2.0 * here.a), abs(c.a + d.a - 2.0 * here.a));
      float edge = max(outline, max(
        smoothstep(creases, creases * 2.0, bend),
        smoothstep(0.006, 0.012, step_)));

      vec3 n = normalize(here.xyz);
      float lit = dot(n, normalize(light));
      vec3 color = mix(vec3(0.56, 0.57, 0.55), vec3(0.92, 0.93, 0.90), smoothstep(-0.1, 0.95, lit));

      // Stripes get wider as the surface gets darker
      float dark = 1.0 - smoothstep(shadow.x, shadow.y, lit);
      float across = (gl_FragCoord.x - gl_FragCoord.y) / ratio * 0.7071 / gap;
      float stripe = abs(fract(across) - 0.5) * 2.0;
      float soft = 1.5 / (gap * ratio);
      float hatch = smoothstep(-soft, soft, dark * 0.6 - stripe) * step(0.01, dark);

      // 0 at the bottom of the gradient, 1 at the top
      float height = gl_FragCoord.y / float(textureSize(map, 0).y);
      float up = gradient * smoothstep(fade.x, fade.y, height);

      float inkiness = max(
        edge * mix(lineOpacity.x, lineOpacity.y, up),
        hatch * mix(hatchOpacity.x, hatchOpacity.y, up));
      color = mix(color, vec3(0.06, 0.07, 0.065), inkiness);
      gl_FragColor = vec4(color, 1.0);
    }`,
  blending: NoBlending,
  depthTest: false,
  depthWrite: false,
});

const screen = new Mesh(new PlaneGeometry(2, 2), ink);
screen.frustumCulled = false;

export function createToon(renderer) {
  const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
  ink.uniforms.map.value = target.texture;

  return {
    material: surface,
    resize(width, height) {
      const ratio = renderer.getPixelRatio();
      target.setSize(Math.floor(width * ratio), Math.floor(height * ratio));
      ink.uniforms.ratio.value = ratio;
    },
    render(scene, camera) {
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(screen, camera);
    },
  };
}
