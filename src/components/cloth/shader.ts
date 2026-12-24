export const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(p, 0.0, 1.0);
}`;

// Distances are in CSS pixels with y down, so the numbers match the layout around the canvas.
export const FRAGMENT = `#version 300 es
precision highp float;

uniform vec2 uSize;      // canvas in CSS px
uniform float uDpr;
uniform float uTime;
uniform float uFront;    // how far down the dye has run, px
uniform float uSeason;   // 0 March, 1 July
uniform float uGround;   // riverbank, px from top
uniform float uScale;    // px per art unit
uniform float uCentre;   // art units at the middle of the view
uniform vec2 uArt;       // art width, height above ground, in units
uniform float uArtBelow; // art height below ground, in units
uniform vec3 uSun;       // x, y, radius in px
uniform vec3 uTouch;     // x, y, strength
uniform vec2 uWords;     // right and bottom edge of the text, kept clear of dots
uniform sampler2D uFrieze;

out vec4 outColor;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.0; a *= 0.5; }
  return s;
}

// Slow folds, as if the cloth were hanging on a line
float fold(vec2 p) {
  return 0.62 * sin(p.x * 0.0062 + 1.7 * sin(p.y * 0.0041 + uTime * 0.11) + uTime * 0.07)
       + 0.26 * sin(p.x * 0.0137 - p.y * 0.006 + uTime * 0.13);
}

// Undyed linen turns yellow-green in the vat, then blue as the air gets to it
vec3 dye(float behind, vec3 indigo) {
  float air = clamp(behind / (uSize.y * 0.36), 0.0, 1.0);
  vec3 c = mix(vec3(0.60, 0.69, 0.32), vec3(0.08, 0.36, 0.45), smoothstep(0.0, 0.34, air));
  c = mix(c, indigo, smoothstep(0.24, 0.9, air));
  return mix(vec3(0.90, 0.925, 0.95), c, smoothstep(-4.0, 16.0, behind));
}

// A printed sun: beaded eye, ring, petals
vec2 sun(vec2 p) {
  vec2 q = (p - uSun.xy) / uSun.z;
  float r = length(q);
  if (r > 1.25) return vec2(0.0);
  float soft = 1.6 / uSun.z;
  float a = atan(q.y, q.x) + uTime * 0.02;
  float petals = 0.60 + 0.38 * pow(abs(cos(a * 8.0)), 0.55);
  float body = smoothstep(petals + soft, petals - soft, r);
  float gap = smoothstep(0.035 + soft, 0.035 - soft, abs(r - 0.52));
  float vein = smoothstep(0.022 + soft, 0.022 - soft, abs(sin(a * 8.0)) * r * 0.125) * step(0.62, r) * step(r, 0.84);
  float ka = floor((a + 3.14159) / 6.28318 * 14.0) + 0.5;
  float ba = ka / 14.0 * 6.28318 - 3.14159;
  float beads = smoothstep(0.055 + soft, 0.055 - soft, length(vec2(cos(a), sin(a)) * r - vec2(cos(ba), sin(ba)) * 0.36));
  float ring = smoothstep(0.02 + soft, 0.02 - soft, abs(r - 0.21));
  float outer = 0.0;
  float kb = floor((a + 3.14159 + 0.19635) / 6.28318 * 16.0);
  float bb = kb / 16.0 * 6.28318 - 3.14159;
  outer = smoothstep(0.045 + soft, 0.045 - soft, length(vec2(cos(a), sin(a)) * r - vec2(cos(bb), sin(bb)) * 1.08));
  return vec2(body * (1.0 - gap) * (1.0 - vein) * (1.0 - beads) * (1.0 - ring), outer);
}

// Pin dots adrift: late-winter flurries in March, fireflies in July
float motes(vec2 p, float cell, float seed) {
  p += vec2(uTime * mix(9.0, 3.0, uSeason), uTime * mix(13.0, -6.0, uSeason)) * (cell / 110.0);
  p.x += sin(uTime * 0.4 + p.y * 0.012) * 9.0;
  vec2 id = floor(p / cell);
  float h = hash(id + seed);
  if (h < 0.60) return 0.0;
  vec2 c = (id + 0.2 + 0.6 * vec2(hash(id + seed + 3.1), hash(id + seed + 7.7))) * cell;
  float twinkle = mix(1.0, 0.45 + 0.55 * sin(uTime * 1.3 + h * 40.0), uSeason);
  float r = mix(1.1, 2.3, hash(id + seed + 1.3));
  return smoothstep(r + 0.7, r - 0.5, length(p - c)) * twinkle;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;

  float f = fold(p);
  float slope = fold(p + vec2(9.0, 3.0)) - f;
  vec2 q = p + vec2(f * 2.4, f * 1.2);

  // A touch sends one soft ring through the cloth
  vec2 away = p - uTouch.xy;
  float dist = length(away) + 0.001;
  float wave = sin(dist * 0.055 - uTime * 5.0) * exp(-dist * 0.011) * uTouch.z;
  q += away / dist * wave * 5.0;

  float weave = noise(vec2(q.x * 0.8, q.y * 0.05)) + noise(vec2(q.x * 0.05, q.y * 0.8)) - 1.0;
  float light = 1.0 + slope * 1.5 + weave * 0.13 + wave * 0.10;

  vec3 indigo = mix(vec3(0.090, 0.128, 0.360), vec3(0.098, 0.180, 0.450), uSeason);
  indigo *= 1.0 + 0.16 * (p.y / uSize.y - 0.5);
  float behind = uFront - p.y + (fbm(p * 0.0075) - 0.5) * uSize.y * 0.30;
  vec3 col = dye(behind, indigo) * light;
  float dyed = smoothstep(0.0, uSize.y * 0.10, behind);

  // Sky
  vec3 warm = vec3(0.970, 0.720, 0.200);
  vec3 cool = vec3(0.930, 0.950, 1.000);
  vec2 s = sun(q);
  // Paler than the buildings in March, so the two never run together
  col = mix(col, mix(vec3(0.60, 0.70, 0.93), warm, uSeason) * light, max(s.x, s.y) * dyed * 0.96);
  float sky = smoothstep(uGround - 6.0, uGround - 60.0, p.y);
  float m = motes(p, 120.0, 1.0) + motes(p, 76.0, 9.0) * 0.6;
  m *= max(smoothstep(uWords.x, uWords.x + 40.0, p.x), smoothstep(uWords.y, uWords.y + 24.0, p.y));
  col = mix(col, mix(cool, warm, uSeason), clamp(m, 0.0, 1.0) * 0.72 * sky * dyed);

  // River
  float below = q.y - uGround;
  if (below > 8.0) {
    float ink = 0.0;
    for (int i = 0; i < 7; i++) {
      float k = float(i);
      float dir = mod(k, 2.0) * 2.0 - 1.0;
      float y = 24.0 + k * 19.0 + sin(q.x * 0.021 + k * 1.7 + uTime * 0.5 * dir) * 4.5;
      float dash = smoothstep(-0.35, -0.1, sin(q.x * (0.05 + 0.006 * k) + k * 2.4 - uTime * 0.7 * dir));
      ink = max(ink, smoothstep(1.7, 0.7, abs(below - y)) * dash);
    }
    col = mix(col, cool * light, ink * 0.62 * dyed);
  }

  // The printed skyline, with hairline cracks where dye crept under the resist
  vec2 art = vec2((q.x - uSize.x * 0.5) / uScale + uCentre, (uGround - q.y) / uScale);
  vec2 uv = vec2(art.x / uArt.x, (art.y + uArtBelow) / (uArt.y + uArtBelow));
  if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) {
    vec4 print = texture(uFrieze, uv);
    float crack = smoothstep(0.020, 0.0, abs(fbm(q * 0.035) - 0.5)) * smoothstep(0.55, 0.75, noise(q * 0.02 + 4.0));
    float a = 1.0 - crack * 0.55;
    vec3 inkCol = mix(print.rgb * vec3(0.90, 0.925, 0.95) / vec3(1.0), print.rgb, dyed);
    col = mix(col, col * (1.0 - print.a) + inkCol * light, a);
  }

  outColor = vec4(col, 1.0);
}`;
