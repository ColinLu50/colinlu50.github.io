import * as THREE from "./vendor/three/three.module.min.js";

// Linear-light atmosphere, high cirrus and a ray-marched cumulus slab.
// Both noise textures are generated locally and owned by this renderer.

const srgbToLinear = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const rgbLin = n => new THREE.Vector3(
  srgbToLinear(((n >> 16) & 255) / 255),
  srgbToLinear(((n >> 8) & 255) / 255),
  srgbToLinear((n & 255) / 255)
);

// Legacy discrete looks (preserved for tests/sky-rendering.html)
const looks = {
  dawn:   { top: 0x6c8ead, coolHor: 0xc8c7cd, warmHor: 0xf0cfb0, shade: 0x7b899f, light: 0xffba9c, sun: 0xffdfb0, ground: 0xb79f8b },
  noon:   { top: 0x32679c, coolHor: 0xc2d5e3, warmHor: 0xd9e3e8, shade: 0x69798a, light: 0xffffff, sun: 0xfff7e4, ground: 0xadb0a8 },
  sunset: { top: 0x587194, coolHor: 0x9b718a, warmHor: 0xefb990, shade: 0x38304d, light: 0xffe0b8, sun: 0xffcd8a, ground: 0x9c8273 },
  night:  { top: 0x0f1e33, coolHor: 0x22334a, warmHor: 0x2c3c52, shade: 0x1f2e42, light: 0x455166, sun: 0xe8eae2, ground: 0x1a2433 }
};

// Continuous 24-hour photographic atmospheric keyframes (linear-converted at init).
const hourPalettes = [
  { h: 0.0,   top: 0x050917, coolHor: 0x192238, warmHor: 0x1e2739, shade: 0x0c101b, light: 0x465570, sun: 0xe6e8e0, ground: 0x16202e },
  { h: 4.5,   top: 0x122238, coolHor: 0x28384e, warmHor: 0x384359, shade: 0x223044, light: 0x748599, sun: 0xeae6dc, ground: 0x1e2736 },
  { h: 5.5,   top: 0x3b5375, coolHor: 0x8992a6, warmHor: 0xdfb196, shade: 0x5d687f, light: 0xf4ccb3, sun: 0xffcfa0, ground: 0x80726b },
  { h: 6.4,   top: 0x816c98, coolHor: 0xc2c8d2, warmHor: 0xf2cfb0, shade: 0x393058, light: 0xffba9c, sun: 0xffe1b2, ground: 0xb79f8b },
  { h: 8.5,   top: 0x618eb6, coolHor: 0xc7d7e2, warmHor: 0xe5e3db, shade: 0x7f95aa, light: 0xfefbf4, sun: 0xfff3d8, ground: 0xb6b2a6 },
  { h: 12.25, top: 0x145a9e, coolHor: 0xc0d4e3, warmHor: 0xd8e3ea, shade: 0x495d76, light: 0xffffff, sun: 0xfff9ea, ground: 0xadb1aa },
  { h: 15.5,  top: 0x5d89b2, coolHor: 0xc6d5e0, warmHor: 0xe4dfd3, shade: 0x7e92a6, light: 0xfff9ee, sun: 0xffefc9, ground: 0xb5aa9c },
  { h: 17.15, top: 0x6481a7, coolHor: 0xb6c1d0, warmHor: 0xf1cba0, shade: 0x7d889e, light: 0xffe8c8, sun: 0xffd79b, ground: 0xaa9482 },
  { h: 18.2,  top: 0x344b86, coolHor: 0x9b718a, warmHor: 0xec8261, shade: 0x211936, light: 0xff966c, sun: 0xffc27c, ground: 0x927a70 },
  { h: 19.15, top: 0x263858, coolHor: 0x4c5873, warmHor: 0xa67c7a, shade: 0x3b445c, light: 0xc49c96, sun: 0xf0be96, ground: 0x3d3b46 },
  { h: 20.3,  top: 0x112036, coolHor: 0x23344a, warmHor: 0x2d3c52, shade: 0x1f2d41, light: 0x6d8094, sun: 0xe6e8e0, ground: 0x192332 },
  { h: 24.0,  top: 0x050917, coolHor: 0x192238, warmHor: 0x1e2739, shade: 0x0c101b, light: 0x465570, sun: 0xe6e8e0, ground: 0x16202e }
];

const paletteKeys = [
  ['skyTop', 'top'],
  ['coolHorizon', 'coolHor'],
  ['warmHorizon', 'warmHor'],
  ['cloudShade', 'shade'],
  ['cloudLight', 'light'],
  ['sunTint', 'sun'],
  ['groundBounce', 'ground']
];

const colors = Object.fromEntries(Object.entries(looks).map(([look, p]) =>
  [look, Object.fromEntries(Object.entries(p).map(([k, v]) => [k, rgbLin(v)]))]));
const hourColors = hourPalettes.map(stop => ({
  h: stop.h,
  top: rgbLin(stop.top), coolHor: rgbLin(stop.coolHor), warmHor: rgbLin(stop.warmHor),
  shade: rgbLin(stop.shade), light: rgbLin(stop.light), sun: rgbLin(stop.sun),
  ground: rgbLin(stop.ground)
}));

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a || 1), 0, 1); return t * t * (3 - 2 * t); };

// A small deterministic weather map and a periodic volume. No downloaded assets.
// Gradient noise drives coverage, erosion, wind shear and fine wisps independently.
function makeCloudMaps() {
  let seed = 27391;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function tile(data, width, height) {
    const map = new THREE.DataTexture(data, width, height);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.minFilter = map.magFilter = THREE.LinearFilter;
    map.needsUpdate = true;
    return map;
  }

  const field = new Uint8ClampedArray(128 * 128 * 4);
  const gradients = new Float32Array(16 * 16 * 2);
  for (let i = 0; i < gradients.length; i += 2) {
    const angle = random() * 2 * Math.PI;
    gradients[i] = Math.cos(angle);
    gradients[i + 1] = Math.sin(angle);
  }
  function gradient(x, y, dx, dy) {
    const i = ((y & 15) * 16 + (x & 15)) * 2;
    return gradients[i] * dx + gradients[i + 1] * dy;
  }
  // One periodic octave. Re-index it at powers of two to pack multiple bands.
  const band = new Float32Array(128 * 128);
  for (let i = 0; i < band.length; ++i) {
    const x = (i >> 3) & 15, y = i >> 10;
    const u = (i & 7) / 8, v = ((i >> 7) & 7) / 8;
    const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    const lo = gradient(x, y, u, v) * (1 - a) + gradient(x + 1, y, u - 1, v) * a;
    const hi = gradient(x, y + 1, u, v - 1) * (1 - a) + gradient(x + 1, y + 1, u - 1, v - 1) * a;
    band[i] = lo + (hi - lo) * b;
  }
  for (let i = 0; i < band.length; ++i) {
    const x = i & 127, y = i >> 7;
    const b = band[((2 * y + 17) & 127) * 128 + ((2 * x + 73) & 127)];
    const c = band[((4 * x + 41) & 127) * 128 + ((4 * y + 7) & 127)];
    field[4 * i] = 128 + 174 * (band[i] + .49 * b + .24 * c);
    field[4 * i + 1] = 128 + 195 * band[i];
    field[4 * i + 2] = 128 + 195 * band[i ^ 8192];
    field[4 * i + 3] = 128 + 157 * (b + .67 * c + .39 * (random() - .5));
  }

  // Splat squared distances from a jittered 5^3 lattice into a 31x31x32 torus.
  // Visiting only the footprint of each seed avoids a 27-neighbour voxel search.
  const distance = new Float32Array(32 * 32 * 32).fill(36);
  for (let i = 0; i < 125; ++i) {
    const x = (i % 5 + random()) * 6.2;
    const y = (Math.floor(i / 5) % 5 + random()) * 6.2;
    const z = (Math.floor(i / 25) + random()) * 6.4;
    for (let k = Math.ceil(z - 6); k < z + 6; ++k) {
      for (let j = Math.ceil(y - 6); j < y + 6; ++j) {
        const yz = (k - z) * (k - z) + (j - y) * (j - y);
        if (yz >= 36) continue;
        const row = ((k & 31) * 32 + (j + 31) % 31) * 32;
        for (let l = Math.ceil(x - 6); l < x + 6; ++l) {
          const n = row + (l + 31) % 31;
          distance[n] = Math.min(distance[n], yz + (l - x) * (l - x));
        }
      }
    }
  }
  // 8x4 tiles with one repeated row and column. RG = adjacent Z slices,
  // BA = adjacent slices of the finer billows. One bilinear fetch per octave.
  const atlas = new Uint8Array(256 * 128 * 4);
  for (let z = 0; z < 32; ++z) {
    for (let y = 0; y < 32; ++y) {
      for (let x = 0; x < 32; ++x) {
        const j = (((z >> 3) * 32 + y) * 256 + (z & 7) * 32 + x) * 4;
        const xy = (y % 31) * 32 + (x % 31);
        const fine = ((y * 2 + 7) % 31) * 32 + ((x * 2 + 13) % 31);
        for (let k = 0; k < 2; ++k) {
          atlas[j + k] = 255 - 42 * Math.sqrt(distance[((z + k) & 31) * 1024 + xy]);
          atlas[j + k + 2] = 255 - 42 * Math.sqrt(distance[((z + k) * 2 & 31) * 1024 + fine]);
        }
      }
    }
  }
  return { weather: tile(new Uint8Array(field.buffer), 128, 128), billows: tile(atlas, 256, 128) };
}

export class SkyRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.time = 0;
    this.look = "noon";
    this.hour = null;
    this.weights = { dawn: 0, noon: 1, sunset: 0, night: 0 };
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: false, antialias: false, powerPreference: "low-power" });
    this.renderer.setPixelRatio(1);
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const maps = makeCloudMaps();
    this.uniforms = {
      weather: { value: maps.weather },
      billows: { value: maps.billows },
      readingLight: { value: 1 },
      resolution: { value: new THREE.Vector2(1, 1) },
      frameSize: { value: new THREE.Vector2(1, 1) },
      drift: { value: 0 },
      pointer: { value: new THREE.Vector2() },
      skyTop: { value: colors.noon.top.clone() },
      coolHorizon: { value: colors.noon.coolHor.clone() },
      warmHorizon: { value: colors.noon.warmHor.clone() },
      cloudShade: { value: colors.noon.shade.clone() },
      cloudLight: { value: colors.noon.light.clone() },
      sunTint: { value: colors.noon.sun.clone() },
      groundBounce: { value: colors.noon.ground.clone() },
      sunPoint: { value: new THREE.Vector2(.5, .12) },
      moonPoint: { value: new THREE.Vector2(.8, .15) },
      sunRadius: { value: 15 },
      moonRadius: { value: 24 },
      sunVis: { value: 1 },
      moonVis: { value: 0 },
      directSun: { value: 1 },
      afterglow: { value: 0 },
      highCloudLight: { value: 1 },
      daylight: { value: 1 },
      geoHorizon: { value: 0.84 },
      horizonLine: { value: 0.90 },
      night: { value: 0 },
      dusk: { value: 0 },
      clearings: { value: Array.from({ length: 12 }, () => new THREE.Vector4(-1, -1, -1, -1)) },
      clearingCount: { value: 0 }
    };
    const vertexShader = `varying vec2 uvScreen;
      void main() { uvScreen=uv; gl_Position=vec4(position.xy,0.,1.); }`;
    const ray = `
        vec3 viewRay(vec2 uv, float hY) {
          float focal = max(frameSize.y * .94, frameSize.x * .42);
          vec2 p = vec2((uv.x - .5) * frameSize.x, (hY - uv.y) * frameSize.y);
          return normalize(vec3(p, focal));
        }`;
    // Only the slowly varying volume is low resolution. The sky, stars, limb
    // AA, fine cloud erosion and reading mask all use the canvas resolution.
    this.volume = new THREE.WebGLRenderTarget(1, 1, {
      depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter
    });
    this.nextVolume = this.volume.clone();
    this.volumeStart = null;
    this.hasNext = false;
    this.uniforms.cloudBuffer = { value: this.volume.texture };
    this.uniforms.nextBuffer = { value: this.nextVolume.texture };
    this.uniforms.volumeMix = { value: 0 };
    const options = {
      uniforms: this.uniforms, vertexShader, depthTest: false, depthWrite: false, toneMapped: false
    };
    this.volumeMaterial = new THREE.ShaderMaterial({
      ...options,
      fragmentShader: `
        precision highp float;
        varying vec2 uvScreen;
        uniform vec2 frameSize, pointer, sunPoint, moonPoint;
        uniform sampler2D weather, billows;
        uniform float drift, geoHorizon, sunVis, afterglow;
        ${ray}
        // Each tile contains the two Z neighbours of two Worley bands. The
        // repeated last texels keep the hardware XY filter inside one tile.
        vec2 volumeNoise(vec3 p) {
          vec3 f = fract(p) * vec3(31., 31., 32.);
          float z = floor(f.z);
          vec2 tile = vec2(mod(z, 8.), floor(z * .125));
          vec4 n = texture2D(billows, (32. * tile + f.xy + .5) / vec2(256., 128.));
          return mix(n.rb, n.ga, fract(f.z));
        }

        // World Y=0 is the condensation level. Weather controls the height
        // and spacing of the towers. Small-scale erosion is confined to skin.
        float mass(vec3 p, float detail) {
          float h = p.y / .46;
          vec4 w = texture2D(weather, p.xz * .053);
          float body = w.r - .568 - .026 * afterglow - (.31 + .64 * afterglow) * h * h;
          if (body < -.23) return body;
          vec2 lobes = volumeNoise(p * .54 + .035 * (w.gbg - .5));
          body += dot(lobes - .50, vec2(.39, .16));
          if (detail > 0. && abs(body) < .22) {
            vec2 edge = volumeNoise(p.zxy * 2.07 + .10 * lobes.xyx);
            body += detail * dot(edge - .51, vec2(.145, .078));
          }
          return body;
        }

        // Increasing step lengths capture local occlusion and neighbouring
        // towers without integrating an entire second view ray.
        float shadow(vec3 p, vec3 L) {
          float depth = 0.;
          float t = .045;
          for (int i = 0; i < 3; ++i) {
            vec3 q = p + L * t;
            if (q.y > .46) break;
            depth += smoothstep(-.025, .145, mass(q, 0.)) * t;
            t *= 2.55;
          }
          return depth;
        }

        // Front-to-back Beer integration. Accumulate light and height as
        // scalars, so colour and phase are evaluated only once per ray.
        vec3 marchClouds(vec3 slope, vec3 wind, vec3 L, float jitter, float detail) {
          const float stepY = .46 / 18.;
          float y = stepY * (.5 + mix(.84, .36, detail) * (jitter - .5));
          float extinction = min(1. / slope.y, 4.5) * 17.;
          vec3 origin = wind + vec3(slope.x, 0., slope.z);
          vec3 ray = vec3(slope.x, 1., slope.z);
          float T = 1.;
          float lit = 0.;
          float height = 0.;
          for (int i = 0; i < 18; ++i) {
            if (y > .46 || T < .018) break;
            vec3 p = origin + ray * y;
            float d = mass(p, detail);
            if (d > -.035) {
              float rho = smoothstep(-.035, .105, d) * smoothstep(.0, .042, y)
                        * (1. - smoothstep(.36, .46, y));
              float weight = T * (1. - exp(-rho * stepY * extinction));
              float tau = shadow(p, L) * 12.;
              float powder = 1. - .32 * exp(-rho * 3.);
              float light = .82 * exp(-tau) + .18 * exp(-tau * .24);
              lit += weight * powder * light;
              height += weight * y / .46;
              T -= weight;
            }
            // Ease into double steps in empty air. A hard switch can move
            // every subsequent sample as a cloud edge crosses the ray.
            y += stepY * (2. - smoothstep(-.30, -.08, d));
          }
          return vec3(T, lit, height);
        }

        void main() {
          vec2 uv = vec2(uvScreen.x, 1. - uvScreen.y) + pointer * .24 / frameSize;
          vec3 V = viewRay(uv, geoHorizon);
          if (V.y < .012) {
            gl_FragColor = vec4(1., 0., 0., 1.);
            return;
          }
          float slope = sqrt(V.y * V.y + .0625 * .0625);
          vec3 S = viewRay(sunPoint, geoHorizon);
          vec3 M = viewRay(moonPoint, geoHorizon);
          vec3 L = normalize(mix(M, S, smoothstep(.1, .75, max(sunVis, afterglow * .74))));
          L.y = max(.075, L.y);
          vec3 wind = vec3(9.41, 0., 14.82) + vec3(.0041, 0., .0013) * drift;
          wind.xz += pointer / frameSize.y * 2.5 + vec2(.18, .32) * afterglow;
          float jitter = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
          vec3 cloud = marchClouds(vec3(V.x/slope, slope, V.z/slope), wind, L, jitter, smoothstep(.075,.29,V.y));
          gl_FragColor = vec4(cloud, 1.);
        }`
    });
    this.material = new THREE.ShaderMaterial({
      ...options,
      fragmentShader: `
        precision highp float;
        varying vec2 uvScreen;
        uniform vec2 resolution, frameSize, pointer, sunPoint, moonPoint;
        uniform vec3 skyTop, coolHorizon, warmHorizon, cloudShade, cloudLight, sunTint, groundBounce;
        uniform float drift, sunRadius, moonRadius, sunVis, moonVis;
        uniform float directSun, afterglow, highCloudLight, daylight;
        uniform float geoHorizon, horizonLine, night;
        uniform sampler2D weather, cloudBuffer, nextBuffer;
        uniform float readingLight, volumeMix;
        uniform vec4 clearings[12];
        uniform int clearingCount;

        float randomAt(vec2 p) {
          vec3 a = fract(vec3(p.x, p.y, p.x) * .1031);
          a += dot(a, a.yzx + 33.33);
          return fract((a.x + a.y) * a.z);
        }
        ${ray}
        float phaseRayleigh(float mu) {
          return .75 * (1. + mu * mu);
        }
        // Peak-normalized Henyey-Greenstein phase function (avoids pow(x,1.5) & clipping).
        float hgPeak(float mu, float g) {
          float d = max(1. + g * g - 2. * g * mu, .0002);
          float r = (1. - g) * (1. - g) / d;
          return r * sqrt(r);
        }
        float gaussian(float dist, float width) {
          float x = dist / width;
          return exp(-x * x);
        }

        // Beyond the last resolved cumulus, haze has no sharp skyline. Use
        // screen-space footprints here: projecting through V.y would stretch
        // the last texel across everything below the geometric horizon.
        vec3 distantMist(vec3 sky, vec2 uv, float shelter) {
          if (uv.y <= .735) return sky;
          float openAir = 1. - .82 * shelter;
          float dx = uv.x - mix(sunPoint.x, moonPoint.x, night);
          float toward = gaussian(dx, .34);
          float low = smoothstep(.78, .94, uv.y);
          vec3 tint = mix(vec3(.956, .982, 1.018), vec3(1.036, 1.012, .973), toward);
          tint = mix(tint, vec3(.89, .94, .99) + vec3(.16, .14, .13) * toward, night);
          sky *= mix(vec3(1.), tint, low * openAir);
          if (uv.y >= .915) return sky;

          // Two anisotropic samples share the existing wind and weather map.
          // Vary both coverage and height so there is no continuous ridge.
          vec2 p = vec2(uv.x - drift * .00036, uv.y - .8);
          vec3 bank = texture2D(weather, p * vec2(.23, 1.12) + vec2(.31, .58)).rgb;
          vec3 veil = texture2D(weather, p * vec2(.84, 3.45) + .095 * bank.gb).rgb;
          float high = uv.y - .786 + .065 * (bank.g - .5) + .025 * (veil.b - .5);
          float nearBand = uv.y - .853 + .084 * (bank.b - .5) + .032 * (veil.g - .5);
          float a = gaussian(high, .030) * smoothstep(.34, .64, .70 * bank.r + .30 * veil.g);
          float b = gaussian(nearBand, .039) * smoothstep(.35, .65, .55 * bank.b + .45 * veil.r);
          float gate = smoothstep(.735, .766, uv.y) * (1. - smoothstep(.86, .915, uv.y));
          a *= .26;
          b *= .21;
          float edge = a * (1. - smoothstep(-.019, .009, high))
                     + b * (1. - smoothstep(-.025, .012, nearBand));

          // All colours are linear. Leave the sun/moon disc to the later
          // source composite, and keep the thin illuminated side local.
          vec3 shade = mix(vec3(.28, .404, .545), vec3(.36, .215, .34), afterglow);
          vec3 lit = mix(vec3(1.12, 1.06, .96), vec3(1.14, .69, .36), afterglow);
          shade = mix(shade, vec3(.004, .007, .023), night);
          lit = mix(lit, vec3(.067, .090, .136), night);
          float silver = mix(.42 * daylight, 1., toward) * (.48 + .52 * veil.r);
          return sky + gate * openAir * ((a + b) * (shade - sky) + edge * silver * (lit - shade));
        }

        float textClearing(vec2 pixel, float clearScale) {
          pixel += (texture2D(weather, pixel / (1650. * clearScale)).gb - .5) * (36. * clearScale);
          // The distance outside the union gives rounded contours. Take
          // only one square root regardless of the number of text boxes.
          float d2 = 1.e8;
          for (int i = 0; i < 12; i++) {
            if (i >= clearingCount) break;
            vec4 box = clearings[i];
            vec2 delta = max(max(box.xy - pixel, pixel - box.zw), 0.);
            d2 = min(d2, dot(delta, delta));
          }
          float feather = min(340. * clearScale, frameSize.x * .44);
          float s = 1. - smoothstep(0., feather, sqrt(d2));
          return s * s * (3. - 2. * s);
        }

        vec3 cloudAt(vec2 uv) {
          vec3 value = texture2D(cloudBuffer, uv).rgb;
          if (volumeMix > 0.) {
            value = mix(value, texture2D(nextBuffer, uv).rgb, volumeMix);
          }
          return value;
        }

        // Subtle analytically shaded moon surface in linear space.
        vec4 moonSurface(vec2 point, float softEdge) {
          vec2 q = point / moonRadius;
          float radius = length(q);
          float z = sqrt(max(0., 1. - dot(q, q)));
          vec3 normal = vec3(q, z);
          float illumination = dot(normal, normalize(vec3(-.74, -.41, .52)));
          float phase = smoothstep(-.16, .64, illumination);
          phase *= smoothstep(-.62, .36, dot(q, normalize(vec2(-.84, -.54))));
          float limb = 1. - smoothstep(1. - softEdge / moonRadius, 1. + softEdge / moonRadius, radius);
          vec2 terrain = q * 2.5 + vec2(z * .65, -z * .45);
          vec4 rock = texture2D(weather, terrain * .10 + .42);
          float plains = smoothstep(.34, .64, rock.r);
          float highlands = texture2D(weather, terrain * .32 + .28).a;
          float albedo = 1. - plains * .24 + (highlands - .5) * .13 + (rock.a - .5) * .08;
          vec3 stone = mix(vec3(.44, .45, .44), vec3(.78, .75, .67), smoothstep(.0, .86, illumination));
          return vec4(stone * albedo, phase * limb * .94);
        }

        // Gentle highlight shoulder compression (preserves midtones <= 0.78 identically).
        vec3 softShoulder(vec3 c) {
          const float knee = .78;
          vec3 x = max(c - knee, 0.);
          return min(c, vec3(knee)) + x / (1. + x / (1. - knee));
        }

        vec3 linearToSrgb(vec3 c) {
          c = max(c, vec3(0.));
          vec3 lo = c * 12.92;
          vec3 hi = 1.055 * pow(c, vec3(1. / 2.4)) - .055;
          return mix(lo, hi, step(vec3(.0031308), c));
        }

        void main() {
          vec2 uv = vec2(uvScreen.x, 1. - uvScreen.y);
          vec2 pixel = uv * frameSize;
          vec2 skyUV = uv + pointer * .24 / frameSize;

          float baseHeight = min(frameSize.y, max(640., frameSize.x * .66));
          float refHeight = baseHeight / (1. + max(0., baseHeight - 1080.) / 1800.);
          float clearScale = clamp(refHeight / 900., .85, 1.48);
          float pixelFootprint = max(frameSize.x / resolution.x, frameSize.y / resolution.y);

          // 3D virtual perspective rays for sky, sun, and moon
          vec3 V = viewRay(skyUV, geoHorizon);
          vec3 S = viewRay(sunPoint, geoHorizon);
          vec3 M = viewRay(moonPoint, geoHorizon);
          float muSun = clamp(dot(V, S), -1., 1.);
          float muMoon = clamp(dot(V, M), -1., 1.);

          float shelter = textClearing(pixel, clearScale);
          float h = max(V.y, 0.);
          float above = 1. - smoothstep(horizonLine - .06, horizonLine + .04, skyUV.y);
          float side = smoothstep(-.10, .99, muSun);
          float twilight = afterglow * (1. - .65 * directSun);
          float sunGlow = max(sunVis, afterglow * .74);
          vec3 moonTint = vec3(.78, .84, 1.);

          // Retain the 24h colour keyframes as an exposure reference. The
          // low sun illuminates a warm band below a cooler ozone-tinted arch.
          float airMass = inversesqrt(h*h + .021);
          vec3 betaR = vec3(.048, .108, .235);
          vec3 optical = betaR + .032;
          vec3 scatter = (1. - exp(-airMass * optical)) / optical;
          vec3 horizon = mix(coolHorizon, warmHorizon, side * (.4 + .6 * sunGlow));
          vec3 sky = mix(skyTop, horizon, exp(-4.85 * h));
          sky += scatter * betaR * (phaseRayleigh(muSun) - 1.) * .105 * daylight;
          sky += scatter * .032 * sunTint * sunGlow *
                 (.67 * hgPeak(muSun, .57) + 1.32 * hgPeak(muSun, .79));
          float arch = gaussian(h - .36, .25);
          float band = gaussian(h - .14, .148);
          sky *= 1. - twilight * arch * vec3(.06, .18, .02);
          sky += twilight * (.36 + .64 * side) * (band * vec3(.70, .205, .066)
               + arch * vec3(.30, .126, .155));
          sky *= 1. - (.18 + .33 * twilight) * (1. - smoothstep(-.24, .02, V.y));

          vec2 toSun = (skyUV - sunPoint) * frameSize;
          vec2 toMoon = (skyUV - moonPoint) * frameSize;
          float sunDist = length(toSun) / sunRadius;
          float moonDist = length(toMoon) / moonRadius;
          float halo = hgPeak(muMoon, .79) * moonVis;
          sky += moonTint * (.024 * halo + .22 * exp(-moonDist * .85) * moonVis);
          vec3 diffuse = sky;

          // Energy-weighted subpixel stars. Cell positions, exposure and
          // the ray-start dither are independent of the animation clock.
          if (night > .001) {
            float cellSize = 15. * clamp(refHeight / 900., .85, 1.4);
            vec2 grid = skyUV * frameSize / cellSize;
            vec2 cell = floor(grid);
            vec2 pos = vec2(randomAt(cell + 4.), randomAt(cell + 81.)) * .76 + .12;
            float mag = randomAt(cell + 31.);
            mag = mag * mag * mag;
            float width = max(.48 * pixelFootprint, .35 + .5 * mag);
            vec2 q = (fract(grid) - pos) * cellSize / width;
            float star = exp(-dot(q,q)) * step(.46, randomAt(cell + 19.));
            vec3 tint = mix(vec3(.66,.79,1.), vec3(1.,.90,.74), randomAt(cell + 53.));
            sky += tint * star * (.014 + mag * mag * 1.05) * night * night
                 * smoothstep(.025, .21, h) * (1. - .82 * halo) * (1. - .87 * shelter);
          }

          // A small bright source behind the volume. Keep the radiance
          // separate from the much wider atmospheric glow until compositing.
          float aa = max(.55 * fwidth(sunDist), .5 * pixelFootprint / sunRadius);
          float disc = 1. - smoothstep(.57 - aa, .86 + aa, sunDist);
          vec3 source = sunVis * above * (
              mix(sunTint, vec3(1., .97, .87), .67) * disc * 6.
            + sunTint * (2.05 * exp(-sunDist * 1.03) + .26 * exp(-sunDist * .24)));
          // The moving terminator needs a wider penumbra when the moon
          // is only partially visible in the twilight crossfade.
          float moonEdge = max(.78 * fwidth(moonDist) * moonRadius, pixelFootprint * .7)
                         + .88 * (1. - moonVis);
          if (moonVis > .001 && moonDist < 1. + moonEdge / moonRadius) {
            vec4 moon = moonSurface(toMoon, moonEdge);
            source += moon.rgb * moon.a * moonVis * above * 1.45;
          }

          // A separate, sheared ice veil. Limit contrast as the projected
          // texture footprint approaches the horizon.
          float invY = inversesqrt(h * h + .0625 * .0625);
          vec2 projected = V.xz * invY;
          vec2 ice = projected * vec2(.075, .22) + vec2(.41, .73)
                   + pointer * .055 / refHeight + drift * vec2(.00013, .00005);
          vec4 streaks = texture2D(weather, ice * .34);
          vec4 wisps = texture2D(weather, ice + .16 * streaks.gb);
          vec4 threads = texture2D(weather, ice * 3.81 + .19 * wisps.gb);
          float cirrus = smoothstep(.52, .8, streaks.r * .45 + wisps.r * .34 + threads.r * .21)
                       * smoothstep(.02, .18, h) * (.29 - .13 * shelter);
          vec3 iceLight = mix(cloudShade, cloudLight, .38 + .58 * highCloudLight);
          sky = mix(sky, iceLight, cirrus);
          source *= 1. - cirrus;

          // Resolve the volume at canvas resolution. Erode in the image
          // plane so the fine wisps don't stretch radially near the horizon.
          float visibility = smoothstep(.02, .125, h);
          if (visibility > 0.) {
            vec2 curlUV = vec2((skyUV.x - .5) * frameSize.x / frameSize.y, geoHorizon - skyUV.y) * 2.65
                        + drift * vec2(.0041, -.0013 * h) + vec2(1., -1.) * pointer * 2.5 / frameSize.y;
            vec4 curl = texture2D(weather, curlUV * .22);
            vec4 wispy = texture2D(weather, curlUV * .88 + .047 * curl.gb);
            float cutoff = smoothstep(.055, .24, h);
            vec4 fine = texture2D(weather, curlUV * 3.5 + .10 * wispy.bg);
            vec2 offset = (curl.gb - .5) * .025 + (wispy.gb - .5) * .014
                        + (fine.gb - .5) * (.008 * cutoff);
            vec2 cloudUV = uvScreen + offset * h * vec2(frameSize.y / frameSize.x, 1.);
            vec3 cloud = cloudAt(cloudUV);
            if (h < .30) {
              // Suppress ray jitter in volume-texel space where distant crowns share one pixel.
              vec2 tap = vec2(3.1, 3.1) / resolution;
              vec3 average = cloudAt(cloudUV + tap) + cloudAt(cloudUV - tap)
                           + cloudAt(cloudUV + vec2(tap.x, -tap.y))
                           + cloudAt(cloudUV + vec2(-tap.x, tap.y));
              cloud = mix(cloud, average * .25, .86 * (1. - smoothstep(.11, .30, h)));
            }
            float edge = (wispy.r - .5) * .46 + (fine.r - .5) * .45 * cutoff;
            float alpha = 1. - smoothstep(.02, .98, cloud.r);
            // Gently soften dense cloud contrast over text in day mode so clouds stay organic
            // and never require a harsh screen-space spotlight halo behind typography.
            float dayCalm = shelter * readingLight;
            alpha *= 1. - .24 * dayCalm;
            float T = 1. - alpha;
            float rim = 4. * alpha * T;
            float lit = min(alpha, max(0., cloud.g + (rim + cloud.g) * edge * .31));
            float top = cloud.b;
            float turbulence = (curl.r - .5) * .43 + (wispy.g - .5) * .22 + edge * .18;
            float grainLight = 1. + turbulence * .58;
            lit *= grainLight;
            float phase = hgPeak(muSun, .82);
            float back = hgPeak(-muSun, .37);
            vec3 ambient = cloudShade * (.85 + .12 * daylight) * grainLight + groundBounce * .035 * daylight;
            vec3 direct = cloudLight * directSun * (.76 + .16 * back + .27 * phase);
            direct += moonTint * moonVis * (.003 + .17 * halo);
            vec3 light = ambient * alpha + cloudLight * (.135 * directSun * top) + direct * lit;
            light += sunTint * phase * (.32 * rim + .28 * lit) * directSun;
            light += twilight * cloudLight * (.23 + .77 * side)
                   * (.19 * lit * lit + .26 * rim + .12 * max(0., alpha - 2. * top));
            light += moonTint * (.28 * halo * rim + .013 * halo * alpha);
            // Lift only genuinely dark cloud undersides behind day typography toward natural sky mist
            light = mix(light, max(light, mix(diffuse, horizon, .35) * alpha * .92), (.42 + .36 * twilight) * dayCalm);
            light = mix(diffuse * alpha, light, smoothstep(.024, .145, h));
            sky += visibility * (light - alpha * sky);
            source *= mix(1., .13 + .87 * T, visibility);
          }
          sky = distantMist(sky, skyUV, shelter);
          // Preserve headroom around bright clouds for the solar core.
          sky = sky / (1. + .41 * max(sky - .48, 0.));
          sky += source;

          // Subtle atmospheric readability floor: matches real sky/horizon tint and only
          // engages when background luminance genuinely drops below safe contrast, avoiding halos.
          vec3 quiet = mix(sky, diffuse, (.10 + .08 * twilight) * shelter);
          float Y = dot(quiet, vec3(.2126,.7152,.0722));
          vec3 skyMist = mix(horizon, mix(diffuse, horizon, .65), .45);
          skyMist = max(skyMist, mix(vec3(.44, .58, .72), vec3(.68, .54, .54), twilight));
          float title = 1. - smoothstep(.22, .44, uv.y);
          float floorY = .19 + .02 * title + .04 * twilight;
          float lift = clamp((floorY - Y) / max(.26, floorY), 0., .32);
          vec3 paper = mix(quiet, skyMist, lift);
          vec3 ink = quiet / max(1., .28 + Y * 9.8);
          sky = mix(sky, mix(ink, paper, readingLight), shelter);

          // Encode once, then dither in display space.
          vec3 finalColor = linearToSrgb(softShoulder(sky));
          float ditherAmp = min(1., 1.15 / max(1., pixelFootprint)) / 255.;
          float grain = (randomAt(gl_FragCoord.xy) - .5) * ditherAmp;
          gl_FragColor = vec4(clamp(finalColor + grain, 0., 1.), 1.);
        }`
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.scene.add(this.quad);
  }
  setLook(look) {
    this.look = look;
    this.hour = null;
    this.setBlend(Object.fromEntries(Object.keys(looks).map(key => [key, +(key === look)])), null);
  }
  setBlend(weights, hour = null) {
    this.weights = weights;
    this.hour = typeof hour === "number" && Number.isFinite(hour) ? (((hour % 24) + 24) % 24) : null;
    if (this.hour !== null) {
      let a = hourColors[0], b = hourColors[1];
      for (let i = 0; i < hourColors.length - 1; i++) {
        if (this.hour >= hourColors[i].h && this.hour <= hourColors[i + 1].h) {
          a = hourColors[i]; b = hourColors[i + 1]; break;
        }
      }
      const t = (this.hour - a.h) / (b.h - a.h || 1);
      const u = t * t * (3 - 2 * t);
      for (const [uniform, key] of paletteKeys) {
        this.uniforms[uniform].value.copy(a[key]).lerp(b[key], u);
      }
    } else {
      for (const [uniform, key] of paletteKeys) {
        const color = this.uniforms[uniform].value.set(0, 0, 0);
        for (const look of Object.keys(looks)) color.addScaledVector(colors[look][key], weights[look]);
      }
    }
    // The live page changes its CSS ink at the same instant. The legacy
    // weight-only preview has no CSS switch and remains continuous.
    this.uniforms.readingLight.value = this.hour === null
      ? 1 - weights.night : +(weights.night <= .5);
    this.uniforms.night.value = weights.night;
    this.uniforms.dusk.value = weights.sunset + weights.dawn * .55;
    this.uniforms.daylight.value = 1 - weights.night;
    this.positionSun();
  }
  positionSun() {
    this.volumeStart = null;
    if (!this.width) return;
    const portrait = this.width < 768;
    const viewportBoost = portrait ? .88 : clamp(Math.min(this.width, this.height) / 920, 1, 1.48);

    if (this.hour !== null) {
      const h = this.hour;
      const sunTheta = ((h - 12.25) / 24) * Math.PI * 2;
      const moonTheta = ((h - 0.25) / 24) * Math.PI * 2;

      const horizonRatio = portrait ? .62 : .80;
      const horizonY = this.height * horizonRatio;
      const apexY = portrait ? 46 : Math.max(54, Math.min(96, this.height * .095));
      const arcHeight = Math.max(120, horizonY - apexY);
      const halfSpanX = portrait ? .42 : .44;

      const sunAlt = Math.cos(sunTheta);
      const sunDome = sunAlt >= 0 ? Math.pow(sunAlt, .74) : sunAlt;
      const sunX = .5 + Math.sin(sunTheta) * halfSpanX;
      const sunY = horizonY - sunDome * arcHeight;
      const sunVis = smooth(-.14, .08, sunAlt) * (1 - this.weights.night * .85);

      const moonAlt = Math.cos(moonTheta);
      const moonDome = moonAlt >= 0 ? Math.pow(moonAlt, .74) : moonAlt;
      const moonX = .5 + Math.sin(moonTheta) * halfSpanX;
      const moonY = horizonY - moonDome * (arcHeight * .94);
      const moonVis = smooth(-.10, .12, moonAlt) * smooth(.15, .75, this.weights.night);

      // Independent solar lighting curves: sun disc sets -> low clouds dim -> high cirrus holds afterglow
      this.uniforms.directSun.value = smooth(-.04, .14, sunAlt) * (1 - this.weights.night * .9);
      this.uniforms.afterglow.value = smooth(-.32, .05, sunAlt) * (1 - smooth(.15, .42, sunAlt));
      this.uniforms.highCloudLight.value = smooth(-.18, .10, sunAlt) * (1 - this.weights.night * .72);

      this.uniforms.sunPoint.value.set(sunX, sunY / this.height);
      this.uniforms.moonPoint.value.set(moonX, moonY / this.height);
      this.uniforms.sunRadius.value = (15.5 + (1 - clamp(sunAlt, 0, 1)) * 6.8) * viewportBoost;
      this.uniforms.moonRadius.value = (23.5 + (1 - clamp(moonAlt, 0, 1)) * 3.5) * viewportBoost;
      this.uniforms.sunVis.value = sunVis;
      this.uniforms.moonVis.value = moonVis;
      this.uniforms.geoHorizon.value = horizonRatio;
      this.uniforms.horizonLine.value = horizonRatio + .05;
      return;
    }

    // Legacy discrete-weight mode (preserved for tests/sky-rendering.html)
    const points = portrait ? { dawn: [.18, 87], noon: [.71, 48], sunset: [.82, 96], night: [.79, 67] } :
      { dawn: [.19, 64], noon: [.78, Math.min(96, this.sunFloor)], sunset: [.90, this.sunFloor], night: [.86, Math.min(126, this.sunFloor)] };
    let x = 0, y = 0, radius = 0;
    for (const look of Object.keys(looks)) {
      const weight = this.weights[look];
      x += points[look][0] * weight;
      y += points[look][1] * weight;
      radius += (look === 'noon' ? 15 : look === 'night' ? 25 : 21) * weight;
    }
    const dayW = 1 - this.weights.night;
    this.uniforms.sunPoint.value.set(x, y / this.height);
    this.uniforms.moonPoint.value.set(x, y / this.height);
    this.uniforms.sunRadius.value = radius * viewportBoost;
    this.uniforms.moonRadius.value = radius * viewportBoost;
    this.uniforms.sunVis.value = dayW;
    this.uniforms.moonVis.value = this.weights.night;
    this.uniforms.directSun.value = dayW;
    this.uniforms.afterglow.value = (this.weights.sunset + this.weights.dawn) * .55;
    this.uniforms.highCloudLight.value = dayW;
    this.uniforms.geoHorizon.value = 1.05;
    this.uniforms.horizonLine.value = 1.2;
  }
  resize(width, height, boxes, portraitTop = 260, viewportHeight = height) {
    this.width = width; this.height = height;
    const floorCap = Math.min(300, Math.max(210, viewportHeight * .22));
    this.sunFloor = Math.max(64, Math.min(portraitTop - 55, viewportHeight - 170, floorCap));
    const dpr = Math.min(typeof window !== "undefined" ? (window.devicePixelRatio || 1) : 1, 1.5);
    const targetW = width * dpr;
    const targetH = height * dpr;
    const maxPixels = 2200 * 1350;
    const scale = Math.min(1, 2560 / targetW, 1600 / targetH, Math.sqrt(maxPixels / Math.max(1, targetW * targetH)));
    const w = Math.max(1, Math.round(targetW * scale));
    const h = Math.max(1, Math.round(targetH * scale));
    this.renderer.setSize(w, h, false);
    this.volume.setSize(Math.ceil(w * .355), Math.ceil(h * .355));
    this.nextVolume.setSize(this.volume.width, this.volume.height);
    this.uniforms.resolution.value.set(w, h);
    this.uniforms.frameSize.value.set(width, height);
    this.uniforms.clearingCount.value = Math.min(boxes.length, 12);
    boxes.slice(0, 12).forEach((r, i) => this.uniforms.clearings.value[i].set(r.left - 8, r.top - 5, r.right + 8, r.bottom + 5));
    this.positionSun();
  }
  render(dt = 0, pointer = { x: 0, y: 0 }) {
    this.time += dt;
    // Wind moves less than a volume texel in 200 ms. Interpolate between
    // independent samples and refresh immediately on a view or light change.
    const interval = .2;
    const u = this.uniforms;
    const moved = u.pointer.value.x !== pointer.x || u.pointer.value.y !== pointer.y;
    u.pointer.value.set(pointer.x, pointer.y);
    let target = null;
    if (moved || this.volumeStart === null || this.time < this.volumeStart ||
        this.time >= this.volumeStart + (this.hasNext ? 2 : 1) * interval) {
      this.volumeStart = this.time;
      this.hasNext = false;
      target = this.volume;
      u.drift.value = this.time;
    } else if (this.time > this.volumeStart && (!this.hasNext || this.time >= this.volumeStart + interval)) {
      if (this.hasNext) {
        [this.volume, this.nextVolume] = [this.nextVolume, this.volume];
        this.volumeStart += interval;
      }
      target = this.nextVolume;
      u.drift.value = this.volumeStart + interval;
      this.hasNext = true;
    }
    if (target) {
      this.quad.material = this.volumeMaterial;
      this.renderer.setRenderTarget(target);
      this.renderer.render(this.scene, this.camera);
      this.renderer.setRenderTarget(null);
    }
    u.cloudBuffer.value = this.volume.texture;
    u.nextBuffer.value = this.nextVolume.texture;
    u.volumeMix.value = this.hasNext ? (this.time - this.volumeStart) / interval : 0;
    u.drift.value = this.time;
    this.quad.material = this.material;
    this.renderer.render(this.scene, this.camera);
    this.canvas.hidden = false;
  }
  dispose() {
    this.uniforms.weather.value.dispose();
    this.uniforms.billows.value.dispose();
    this.volume.dispose();
    this.nextVolume.dispose();
    this.volumeMaterial.dispose();
    this.quad.geometry.dispose();
    this.material.dispose();
    this.renderer.dispose();
  }
}
