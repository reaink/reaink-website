export const vertexShader = `
varying vec2 panelUv;

void main() {
  panelUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const fragmentShader = `
uniform sampler2D currentSheet;
uniform sampler2D previousSheet;
uniform vec2 pointer;
uniform float aspect;
uniform float pressure;
uniform float scrollShift;
uniform float progress;
uniform float direction;
varying vec2 panelUv;

void main() {
  vec2 uv = panelUv;
  vec2 metric = vec2(aspect, 1.0);
  vec2 delta = (uv - pointer) * metric;
  float lens = (1.0 - smoothstep(0.035, 0.48, length(delta))) * pressure;

  // Triangular facets refract the print at different angles under the pointer.
  vec2 grid = vec2(uv.x * aspect + uv.y * 0.32, uv.y) * 5.5;
  vec2 tile = floor(grid);
  vec2 f = fract(grid);
  float opposite = mod(tile.x + tile.y, 2.0);
  float diagonal = mix(f.x + f.y - 1.0, f.x - f.y, opposite);
  vec2 normal = normalize(vec2(mix(-0.9, 0.75, opposite), 0.85) * sign(diagonal));
  float light = dot(normal, normalize(vec2(0.42, 0.72) - delta * 1.5));
  vec2 refracted = clamp(uv + lens * (normal * 0.018 - delta * 0.075) / metric, 0.0, 1.0);
  refracted.y += 4.0 * refracted.y * (1.0 - refracted.y) * scrollShift;
  vec3 color = texture2D(currentSheet, refracted).rgb;

  if (progress < 1.0) {
    const float slats = 9.0;
    float travel = direction > 0.0 ? uv.x : 1.0 - uv.x;
    float slot = min(slats - 1.0, floor(travel * slats));
    float t = smoothstep(0.0, 1.0, (progress - slot / (slats - 1.0) * 0.46) / 0.54);
    float angle = 3.14159265 * t;
    float depth = sin(angle);
    float face = max(0.015, abs(cos(angle)));
    float local = clamp(travel * slats - slot, 0.0, 1.0) - 0.5;
    float sheetX = (slot + 0.5 + clamp(local / face, -0.5, 0.5)) / slats;
    vec2 sampleAt = vec2(direction > 0.0 ? sheetX : 1.0 - sheetX, refracted.y);
    sampleAt.y += local * depth * 0.035;
    vec3 paper = t < 0.5 ? texture2D(previousSheet, sampleAt).rgb : texture2D(currentSheet, sampleAt).rgb;
    float edge = 1.0 - smoothstep(face * 0.5 - 0.012, face * 0.5 + 0.002, abs(local));
    vec3 shadow = color * (1.0 - 0.36 * depth);
    paper = paper * (1.0 - 0.30 * depth) + vec3(0.12, 0.13, 0.14) * depth;
    color = mix(shadow, paper, mix(1.0, edge, smoothstep(0.0, 0.04, depth)));
  }

  float seam = 1.0 - smoothstep(0.0, 0.025, abs(diagonal));
  color *= 1.0 + lens * light * 0.12;
  color += vec3(0.13, 0.15, 0.16) * lens * (0.32 + 0.60 * max(light, 0.0) + seam * 0.55);
  gl_FragColor = vec4(color, 1.0);
}
`;
