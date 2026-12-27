import { useRef, useEffect, useCallback, type RefObject } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useDocumentVisible } from '../../hooks/useDocumentVisible';
import { useThemeColors } from '../../hooks/useThemeColors';
import { SMEE_INK, SMEE_PAPER } from './smeeColors';

/** How far the model rises while the launcher is hovered. */
const HOVER_LIFT = 0.08;
/** Turned a little to his right, so the pages show beside the front cover. */
const RESTING_YAW = -0.62;
/** The raised arm's angle at rest, and how far the wave swings it. */
const WAVE_REST = -0.75;
const WAVE_SWING = 0.45;
/** A blink every few seconds, in seconds. */
const BLINK_EVERY = 4.2;
const BLINK_LASTS = 0.14;

const EYES = [-0.2, 0.24];
const LEGS = [-0.24, 0.24];

/**
 * SMEE, the subject matter expert entity: a small red book with a face, arms
 * and feet. He is built from three.js primitives, so there is no model file to
 * download or decode. SmeeGlyph.tsx is the same figure drawn flat.
 */
function SmeeModel({
  animate,
  hoveredRef,
  cover,
}: {
  animate: boolean;
  hoveredRef?: RefObject<boolean>;
  cover: string;
}) {
  const bodyRef = useRef<THREE.Group>(null);
  const eyesRef = useRef<THREE.Group>(null);
  const armRef = useRef<THREE.Group>(null);
  const hoverRef = useRef(0);

  useFrame(({ clock }) => {
    if (!bodyRef.current || !eyesRef.current || !armRef.current || !animate) return;
    const t = clock.elapsedTime;
    const body = bodyRef.current;

    // 0 at rest, 1 fully hovered, eased between the two.
    hoverRef.current = THREE.MathUtils.lerp(hoverRef.current, hoveredRef?.current ? 1 : 0, 0.08);
    const hover = hoverRef.current;

    // A slow float, with a sway and a tilt at other frequencies so the three
    // never fall into step, and the lift on hover.
    body.position.y = Math.sin(t * 1.5) * 0.04 + hover * HOVER_LIFT;
    body.position.x = Math.sin(t * 0.8) * 0.02;
    body.rotation.z = Math.sin(t * 1.2) * 0.03;
    body.rotation.x = Math.sin(t * 0.9) * 0.02;
    // He looks around, and turns to face the visitor on hover.
    body.rotation.y = (1 - hover) * Math.sin(t * 0.4) * 0.1 - hover * RESTING_YAW * 0.45;

    armRef.current.rotation.z = WAVE_REST + hover * Math.sin(t * 9) * WAVE_SWING;
    eyesRef.current.scale.y = t % BLINK_EVERY > BLINK_EVERY - BLINK_LASTS ? 0.1 : 1;
  });

  return (
    <group ref={bodyRef}>
      <group rotation={[0, RESTING_YAW, 0]} position={[0, 0.13, 0]} scale={1.08}>
        {/* The book: two covers, the spine that joins them, and the pages */}
        <mesh position={[0, 0, 0.215]}>
          <boxGeometry args={[1.12, 1.34, 0.07]} />
          <meshStandardMaterial color={cover} roughness={0.55} />
        </mesh>
        <mesh position={[0, 0, -0.215]}>
          <boxGeometry args={[1.12, 1.34, 0.07]} />
          <meshStandardMaterial color={cover} roughness={0.55} />
        </mesh>
        <mesh position={[-0.53, 0, 0]}>
          <boxGeometry args={[0.08, 1.34, 0.5]} />
          <meshStandardMaterial color={cover} roughness={0.55} />
        </mesh>
        <mesh position={[0.01, 0, 0]}>
          <boxGeometry args={[1.06, 1.24, 0.36]} />
          <meshStandardMaterial color={SMEE_PAPER} roughness={0.9} />
        </mesh>

        {/* Face, on the front cover */}
        <group ref={eyesRef} position={[0, 0.16, 0.245]}>
          {EYES.map((x) => (
            <group key={x} position={[x, 0, 0]}>
              <mesh scale={[1, 1, 0.35]}>
                <sphereGeometry args={[0.19, 24, 16]} />
                <meshStandardMaterial color={SMEE_PAPER} roughness={0.4} />
              </mesh>
              <mesh position={[x < 0 ? 0.03 : -0.03, -0.01, 0.055]} scale={[1, 1, 0.3]}>
                <sphereGeometry args={[0.095, 20, 14]} />
                <meshStandardMaterial color={SMEE_INK} roughness={0.3} />
              </mesh>
            </group>
          ))}
        </group>
        {/* Half a ring, turned over into a smile */}
        <mesh position={[0.02, -0.18, 0.255]} rotation={[0, 0, Math.PI]}>
          <torusGeometry args={[0.15, 0.033, 10, 20, Math.PI]} />
          <meshStandardMaterial color={SMEE_INK} roughness={0.5} />
        </mesh>

        {/* Arms: his right hangs, his left is raised and waves on hover */}
        <mesh position={[-0.69, -0.2, 0.05]} rotation={[0, 0, -0.7]}>
          <capsuleGeometry args={[0.07, 0.26, 6, 12]} />
          <meshStandardMaterial color={cover} roughness={0.55} />
        </mesh>
        <group ref={armRef} position={[0.56, -0.05, 0.05]} rotation={[0, 0, WAVE_REST]}>
          <mesh position={[0, 0.18, 0]}>
            <capsuleGeometry args={[0.07, 0.28, 6, 12]} />
            <meshStandardMaterial color={cover} roughness={0.55} />
          </mesh>
        </group>

        {/* Legs and feet */}
        {LEGS.map((x) => (
          <group key={x} position={[x, -0.78, 0]}>
            <mesh>
              <capsuleGeometry args={[0.07, 0.2, 6, 12]} />
              <meshStandardMaterial color={cover} roughness={0.55} />
            </mesh>
            <mesh position={[0, -0.17, 0.07]} scale={[1, 0.6, 1.5]}>
              <sphereGeometry args={[0.12, 18, 12]} />
              <meshStandardMaterial color={cover} roughness={0.55} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

interface SmeeMascotProps {
  /**
   * Called once if the WebGL context is lost after mount (iOS Safari reclaiming
   * it under memory pressure or after long backgrounding, a GPU-process crash,
   * or the browser force-losing the oldest context at the per-page cap). The
   * caller is expected to swap to its static stand-in: three.js `preventDefault`s
   * the event and then early-returns from every render until a restore that may
   * never arrive, which leaves an empty canvas and a rAF loop ticking for
   * nothing — and neither an error boundary nor the mount-time WebGL probe can
   * observe it.
   */
  onContextLost?: () => void;
  /**
   * Whether the pointer is over the launcher, owned by ChatWidgetButton. It
   * drives the hover lift; a ref so hovering never re-renders the canvas. The
   * lift used to come from a raycast on the canvas, which made the canvas a hit
   * target, and swapping the launcher's subtree mid-tap then dropped the click.
   */
  hoveredRef?: RefObject<boolean>;
  /** True while the launcher is hidden (stepped aside), which stops the render loop. */
  paused?: boolean;
}

const SmeeMascot = ({ onContextLost, hoveredRef, paused = false }: SmeeMascotProps) => {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const docVisible = useDocumentVisible();
  const { accent } = useThemeColors();

  // Keep the 3D mascot, but: honor reduced-motion (render the model once, no idle
  // animation) and pause the render loop entirely when the tab is backgrounded or
  // the launcher is hidden — so it stops burning GPU/battery off-screen. dpr is
  // capped to keep it light on mobile/high-DPI screens; at 64x64 antialiasing
  // costs little, and without it the book's straight edges are drawn as steps.
  const frameloop: 'always' | 'demand' | 'never' = reducedMotion
    ? 'demand'
    : docVisible && !paused
      ? 'always'
      : 'never';

  // onCreated fires once, so the listener has to reach the CURRENT callback
  // through a ref rather than closing over the one that existed at mount.
  const lostHandlerRef = useRef(onContextLost);
  useEffect(() => {
    lostHandlerRef.current = onContextLost;
  }, [onContextLost]);
  const detachRef = useRef<(() => void) | null>(null);

  const handleCreated = useCallback(({ gl }: { gl: THREE.WebGLRenderer }) => {
    const canvasEl = gl.domElement;
    const onLost = () => lostHandlerRef.current?.();
    canvasEl.addEventListener('webglcontextlost', onLost);
    detachRef.current = () => canvasEl.removeEventListener('webglcontextlost', onLost);
  }, []);

  useEffect(() => () => detachRef.current?.(), []);

  return (
    // Click-through all the way down, canvas included (R3F's wrapper sets
    // pointer-events: auto unless told otherwise): the launcher <button> must
    // stay the target of every pointer event so a subtree swap mid-tap cannot
    // drop the click. Hover reaches the model through hoveredRef instead.
    <div className="w-full h-full" style={{ pointerEvents: 'none' }}>
      <Canvas
        // No tone mapping: the cover is the site's red, not a filmic reading of it.
        flat
        frameloop={frameloop}
        dpr={[1, 2]}
        gl={{ alpha: true, antialias: true }}
        camera={{ position: [0, 0, 3], fov: 45 }}
        style={{ pointerEvents: 'none' }}
        onCreated={handleCreated}
      >
        <ambientLight intensity={2.1} />
        <directionalLight position={[2, 3, 5]} intensity={1.2} />
        <SmeeModel animate={!reducedMotion} hoveredRef={hoveredRef} cover={accent} />
      </Canvas>
    </div>
  );
};

export default SmeeMascot;
