import { useEffect, useRef } from 'react';
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderer,
} from 'three';

const COLUMNS = 190;
const ROWS = 96;
const SPAN = new Vector2(7.2, 3.6);

const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSize;
  uniform vec2 uSpan;
  uniform vec2 uSourceA;
  uniform vec2 uSourceB;
  attribute vec2 aGrid;
  varying float vAmplitude;
  varying float vDepth;

  float ripple(vec2 point, vec2 source) {
    float distanceToSource = distance(point, source);
    return sin(distanceToSource * 3.4 - uTime * 1.25) / (1.0 + distanceToSource * 0.42);
  }

  void main() {
    vec2 point = aGrid * uSpan;
    // Two coherent sources: where their crests meet the surface rises, where a
    // crest meets a trough it goes flat. That banding is the interference pattern.
    float amplitude = 0.5 * (ripple(point, uSourceA) + ripple(point, uSourceB));
    vAmplitude = amplitude;
    vec4 viewPosition = modelViewMatrix * vec4(point.x, amplitude * 0.42, point.y, 1.0);
    vDepth = -viewPosition.z;
    gl_Position = projectionMatrix * viewPosition;
    gl_PointSize = uSize * (0.75 + max(amplitude, 0.0) * 1.9) / vDepth;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uInk;
  uniform vec3 uAccent;
  varying float vAmplitude;
  varying float vDepth;

  void main() {
    vec2 fromCenter = gl_PointCoord - 0.5;
    float disc = 1.0 - smoothstep(0.32, 0.5, length(fromCenter));
    if (disc <= 0.0) discard;
    float crest = smoothstep(0.12, 0.5, vAmplitude);
    vec3 color = mix(uInk, uAccent, crest);
    float fade = smoothstep(11.0, 3.0, vDepth);
    float alpha = disc * fade * (0.34 + 0.66 * smoothstep(-0.35, 0.5, vAmplitude));
    gl_FragColor = vec4(color, alpha);
  }
`;

interface InterferenceFieldProps {
  /** Point colour at rest (CSS colour string). */
  ink: string;
  /** Colour of the wave crests (CSS colour string). */
  accent: string;
  /** Called once the first frame is on screen, so a static fallback can step aside. */
  onReady?: () => void;
}

/**
 * A two-source interference pattern drawn as a field of points: one source
 * drifts on its own, the other follows the pointer, and the crests where the
 * two waves reinforce each other light up in the accent colour. It sits behind
 * the QDEV INC band as a picture of the thing QDEV's users work with.
 *
 * Decorative only (`aria-hidden`), and it renders only while on screen and the
 * tab is visible. The caller is responsible for the WebGL / reduced-motion gate.
 */
export default function InterferenceField({ ink, accent, onReady }: InterferenceFieldProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const colorsRef = useRef({ ink, accent });
  const materialRef = useRef<ShaderMaterial | null>(null);

  useEffect(() => {
    colorsRef.current = { ink, accent };
    const material = materialRef.current;
    if (!material) return;
    (material.uniforms.uInk.value as Color).set(ink);
    (material.uniforms.uAccent.value as Color).set(accent);
  }, [ink, accent]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'low-power' });
    } catch {
      return; // No context available: the static fallback stays.
    }
    renderer.setClearColor(0x000000, 0);
    const canvas = renderer.domElement;
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'display:block;width:100%;height:100%';
    host.appendChild(canvas);

    const scene = new Scene();
    const camera = new PerspectiveCamera(38, 1, 0.1, 40);
    camera.position.set(0, 2.5, 5.4);
    camera.lookAt(0, -0.35, 0);

    const grid = new Float32Array(COLUMNS * ROWS * 2);
    let cursor = 0;
    for (let row = 0; row < ROWS; row += 1) {
      for (let column = 0; column < COLUMNS; column += 1) {
        grid[cursor++] = (column / (COLUMNS - 1)) * 2 - 1;
        grid[cursor++] = (row / (ROWS - 1)) * 2 - 1;
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('aGrid', new Float32BufferAttribute(grid, 2));
    // Points are placed in the shader, so three.js cannot compute bounds itself.
    geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array(COLUMNS * ROWS * 3), 3));

    const sourceB = new Vector2(2.2, 0.4);
    const pointerTarget = sourceB.clone();
    const material = new ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uSize: { value: 18 },
        uSpan: { value: SPAN },
        uSourceA: { value: new Vector2(-2.4, -0.6) },
        uSourceB: { value: sourceB },
        uInk: { value: new Color(colorsRef.current.ink) },
        uAccent: { value: new Color(colorsRef.current.accent) },
      },
    });
    materialRef.current = material;
    const points = new Points(geometry, material);
    points.frustumCulled = false;
    scene.add(points);

    const resize = () => {
      const { clientWidth, clientHeight } = host;
      if (!clientWidth || !clientHeight) return;
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.75);
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(clientWidth, clientHeight, false);
      camera.aspect = clientWidth / clientHeight;
      // Narrow screens see less of the field's width: pull the camera back so the pattern still reads.
      camera.position.z = camera.aspect < 1 ? 7.4 : 5.4;
      camera.updateProjectionMatrix();
      material.uniforms.uSize.value = 0.021 * clientHeight * pixelRatio * (camera.aspect < 1 ? 1.5 : 1);
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    resize();

    const onPointerMove = (event: PointerEvent) => {
      const bounds = host.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
      const y = ((event.clientY - bounds.top) / bounds.height) * 2 - 1;
      pointerTarget.set(x * SPAN.x * 0.72, y * SPAN.y * 0.9);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let frame = 0;
    let running = false;
    let onScreen = false;
    let lost = false;
    let announced = false;
    let previous = performance.now();

    const tick = (now: number) => {
      const delta = Math.min((now - previous) / 1000, 0.05);
      previous = now;
      material.uniforms.uTime.value += delta;
      sourceB.lerp(pointerTarget, 1 - Math.exp(-delta * 2.2));
      renderer.render(scene, camera);
      if (!announced) {
        announced = true;
        onReady?.();
      }
      frame = requestAnimationFrame(tick);
    };
    const sync = () => {
      const shouldRun = onScreen && !lost && document.visibilityState === 'visible';
      if (shouldRun && !running) {
        running = true;
        previous = performance.now();
        frame = requestAnimationFrame(tick);
      } else if (!shouldRun && running) {
        running = false;
        cancelAnimationFrame(frame);
      }
    };

    const intersectionObserver = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      sync();
    });
    intersectionObserver.observe(host);
    document.addEventListener('visibilitychange', sync);

    const onContextLost = (event: Event) => {
      event.preventDefault();
      lost = true;
      sync();
    };
    const onContextRestored = () => {
      lost = false;
      sync();
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    return () => {
      running = false;
      cancelAnimationFrame(frame);
      intersectionObserver.disconnect();
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      materialRef.current = null;
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      canvas.remove();
    };
    // Mount once; colour changes are applied through the uniforms above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={hostRef} aria-hidden="true" className="absolute inset-0" />;
}
