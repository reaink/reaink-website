import { Camera, Color, DoubleSide, Mesh, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderer } from "three";

const vertex = `
  uniform float aspect;
  uniform vec2 pointer, pulseOrigin;
  uniform float energy, pulse, time;
  varying vec3 surface;
  varying float across, activity;
  const float pi = 3.14159265;

  vec3 spine(float u, float narrow) {
    float arc = sin(pi * u);
    float sweep = sin(2.0 * pi * u - 0.48);
    float desktop = 0.63 + 0.39 * arc - 0.34 * u + 0.12 * sweep;
    float mobile = 0.28 + 0.48 * arc - 0.09 * u + 0.13 * sweep;
    float edge = smoothstep(0.06, 0.45, abs(u - 0.5));
    float bend = 0.031 * sin(2.0 * pi * u - 0.22 * time + 0.2)
               + 0.019 * sin(3.6 * pi * u + 0.15 * time);
    float depth = 0.063 * sin(2.0 * pi * u + 0.18)
                + 0.024 * sin(3.0 * pi * u - 0.18 * time);
    return vec3((1.22 * u - 0.61) * aspect, 0.5 - mix(desktop, mobile, narrow) + bend * (0.4 + 0.6 * edge), depth);
  }

  void main() {
    float u = uv.x;
    float v = uv.y * 2.0 - 1.0;
    float narrow = 1.0 - smoothstep(0.72, 1.65, aspect);
    vec3 center = spine(u, narrow);
    vec3 tangent = normalize(spine(u + 0.002, narrow) - spine(u - 0.002, narrow));
    vec2 aim = vec2((pointer.x - 0.5) * aspect, 0.5 - pointer.y);
    vec2 delta = aim - center.xy;
    float pull = energy * exp(-8.0 * dot(delta, delta));
    vec2 origin = vec2((pulseOrigin.x - 0.5) * aspect, 0.5 - pulseOrigin.y);
    float front = (length(center.xy - origin) - pulse * length(vec2(aspect, 1.0))) / (0.20 + 0.045 * aspect + 0.08 * pulse);
    float envelope = smoothstep(0.0, 0.19, pulse) * (1.0 - smoothstep(0.60, 1.0, pulse));
    float wave = exp(-front * front) * envelope;
    float twist = 0.34 + 1.48 * sin(2.0 * pi * u + 0.2) - 0.39 * cos(4.0 * pi * u - 0.24);
    twist += 0.23 * sin(3.0 * pi * u + 0.24 * time) + 0.14 * sin(4.2 * pi * u - 0.17 * time);
    twist += 0.44 * pull + 0.42 * wave;

    vec3 lateral = normalize(vec3(-tangent.y, tangent.x, 0.0));
    vec3 upright = normalize(cross(tangent, lateral));
    vec3 widthAxis = cos(twist) * lateral + sin(twist) * upright;
    vec3 normal = cross(tangent, widthAxis);
    float breadth = mix(0.14, 0.067, narrow) * (1.0 + 0.19 * cos(2.0 * pi * u - 0.3));
    // Two long scored folds give the sheet three planes with different lighting.
    float fold = 0.40 * abs(v + 0.18) - 0.27 * abs(v - 0.52) - 0.10;
    surface = center + breadth * (v * widthAxis + fold * normal);
    surface.xy += 0.085 * pull * delta + 0.026 * wave * lateral.xy;
    surface.z += 0.048 * pull + 0.042 * wave;
    vec2 projected = surface.xy + surface.z * vec2(0.14, 0.22);
    across = v;
    activity = max(pull, wave);
    gl_Position = vec4(2.0 * projected / vec2(aspect, 1.0), -surface.z, 1.0);
  }
`;

const fragment = `
  uniform vec3 ink;
  uniform float aspect;
  varying vec3 surface;
  varying float across, activity;

  void main() {
    vec3 face = normalize(cross(dFdx(surface), dFdy(surface)));
    float light = abs(dot(face, normalize(vec3(-0.46, 0.68, 0.56))));
    // Fade fine ruling where the turned edge becomes narrower than a pixel.
    float count = mix(13.0, 25.0, smoothstep(0.72, 1.65, aspect));
    float ruling = (across + 1.0) * 0.5 * count;
    float pixel = max(fwidth(ruling), 0.001);
    float distanceToLine = abs(fract(ruling + 0.5) - 0.5);
    float line = (1.0 - smoothstep(0.13 * pixel, 0.94 * pixel, distanceToLine))
               * (1.0 - smoothstep(0.55, 1.05, pixel));
    float edgePixel = max(fwidth(across), 0.001);
    float edges = min(1.0 - abs(across), min(abs(across + 0.18), abs(across - 0.52)));
    float crease = 1.0 - smoothstep(0.1 * edgePixel, 1.15 * edgePixel, edges);
    float alpha = 0.025 + 0.064 * light + line * (0.28 + 0.17 * light) + 0.22 * crease;
    // Keep the central lettering quiet while retaining depth near both page edges.
    float edge = smoothstep(0.10, 0.45, abs(surface.x / aspect));
    alpha *= (0.45 + 0.55 * edge) * (1.0 + 0.32 * activity);
    gl_FragColor = vec4(ink, min(alpha, 0.72));
    #include <colorspace_fragment>
  }
`;

export function createInkRibbon(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, depth: false, stencil: false, powerPreference: "low-power" });
  renderer.setClearColor(0x000000, 0);
  const uniforms = {
    aspect: { value: 1 },
    pointer: { value: new Vector2(0.5, 0.5) },
    pulseOrigin: { value: new Vector2(0.5, 0.5) },
    energy: { value: 0 },
    pulse: { value: 1 },
    time: { value: 0 },
    ink: { value: new Color() },
  };
  const material = new ShaderMaterial({
    uniforms, vertexShader: vertex, fragmentShader: fragment, side: DoubleSide,
    transparent: true, depthWrite: false, depthTest: false, forceSinglePass: true,
  });
  const geometry = new PlaneGeometry(1, 1, 160, 28);
  const ribbon = new Mesh(geometry, material);
  ribbon.frustumCulled = false;
  const scene = new Scene();
  scene.add(ribbon);
  const camera = new Camera();
  let lastInk = "", disposed = false;

  return {
    resize(width: number, height: number) {
      if (disposed || !(width > 0 && height > 0)) return;
      const scale = Math.min(window.devicePixelRatio || 1, 1.5, 2160 / width, 1600 / height);
      renderer.setSize(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)), false);
      uniforms.aspect.value = width / height;
    },
    draw(pointerX: number, pointerY: number, energy: number, pulse: number, ink: string,
      time = 0, pulseX = pointerX, pulseY = pointerY) {
      if (disposed) return;
      if (ink !== lastInk) { uniforms.ink.value.setStyle(ink); lastInk = ink; }
      uniforms.pointer.value.set(pointerX, pointerY);
      uniforms.pulseOrigin.value.set(pulseX, pulseY);
      uniforms.energy.value = energy;
      uniforms.pulse.value = pulse;
      uniforms.time.value = time;
      renderer.render(scene, camera);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
