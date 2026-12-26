import { lazy, Suspense, useState, useRef, useEffect } from 'react';
import { checkWebGLSupport } from '../../utils/checkWebGL';
import { isPrerender } from '../../utils/prerender';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { clusters } from '../../data/infrastructureTopology';
import ErrorBoundary from '../ErrorBoundary';
import type { TopologyControlHandle } from './TopologyScene';
import { TopologyFallback2D } from './TopologyFallback2D';
import { TopologyControls } from './TopologyControls';
import { FallbackDetail } from './FallbackDetail';
import { TopologyText } from './TopologyText';
import { slugify } from '../../utils/slugify';
import { PAGE_CONTAINER } from '../page/pageContainer';

// The scene pulls in three.js, React Three Fiber and drei (about 300 KB). It
// only renders on desktops with WebGL, so it loads on demand: imported
// statically, every phone preloaded it at high priority on /aws, competing
// with the stylesheet for bandwidth before the first paint. The section is far
// down the page, so it also waits until the stage is near the viewport.
const TopologyScene = lazy(() => import('./TopologyScene').then((module) => ({ default: module.TopologyScene })));

const HEADING = 'What is the infrastructure stack?';
const cannotObserve = () => typeof IntersectionObserver === 'undefined';
const pad = (n: number) => String(n).padStart(2, '0');

export function InfraTopology() {
  const isDesktop = useMediaQuery('(min-width: 768px)');
  // Render the 2D fallback (the false branch below) when WebGL is unavailable
  // OR during the build-time prerender crawl, so headless renders get a stable,
  // crawlable DOM instead of a never-idle WebGL canvas. The probe creates a
  // WebGL context, so it comes last: a phone never runs it.
  const use3D = isDesktop && !isPrerender() && checkWebGLSupport();

  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(null);
  const controlRef = useRef<TopologyControlHandle | null>(null);
  const [hintVisible, setHintVisible] = useState(true);

  const stageRef = useRef<HTMLDivElement>(null);
  // `near` latches and mounts the scene; `onScreen` follows the stage and runs
  // its render loop. Both are true from the start where nothing can observe the
  // stage; the first render never shows it (use3D), so hydration still matches.
  const [near, setNear] = useState(cannotObserve);
  const [onScreen, setOnScreen] = useState(cannotObserve);

  useEffect(() => {
    const stage = stageRef.current;
    if (!use3D || !stage || cannotObserve()) return;
    const nearObserver = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        nearObserver.disconnect();
        setNear(true);
      },
      { rootMargin: '600px 0px' },
    );
    // R3F restarts its clock whenever the loop stops or starts; the margin keeps
    // that jump out of sight.
    const screenObserver = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), {
      rootMargin: '200px 0px',
    });
    nearObserver.observe(stage);
    screenObserver.observe(stage);
    return () => {
      nearObserver.disconnect();
      screenObserver.disconnect();
    };
  }, [use3D]);

  // Hide hint after first interaction or after 5 seconds
  useEffect(() => {
    if (!hintVisible) return;
    const timer = setTimeout(() => setHintVisible(false), 5000);
    return () => clearTimeout(timer);
  }, [hintVisible]);

  const handleSelectCluster = (id: string | null) => {
    setSelectedClusterId(id);
    setHintVisible(false);
  };

  // The scene owns selection while it is mounted, because it also moves the
  // camera. Until its chunk arrives the page selects for itself, so a click
  // always opens or closes the detail panel.
  const showCluster = (id: string | null) => {
    const scene = controlRef.current;
    if (!scene) {
      setNear(true);
      handleSelectCluster(id);
    } else if (id) {
      scene.flyTo(id);
    } else {
      scene.reset();
    }
  };

  const serviceCount = clusters.reduce((total, cluster) => total + cluster.services.length, 0);
  const selectedCluster = clusters.find((c) => c.id === selectedClusterId) ?? null;

  return (
    <section className="relative overflow-hidden border-t border-ink/15 bg-canvas pt-14 md:pt-24">
      <div className={PAGE_CONTAINER}>
        <div data-print="keep-next" className="mb-8 grid items-end gap-8 md:mb-12 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <p className="label-mono mb-5 flex items-center gap-3 text-accent">
              <span aria-hidden="true" className="h-px w-8 bg-accent" />
              Infrastructure powering thechrisgrey.com
            </p>
            <h2 id={slugify(HEADING)} className="type-display text-balance text-display-lg text-ink">
              {HEADING}
            </h2>
          </div>
          {/* The size of the system, read straight from the topology data. */}
          <dl className="grid grid-cols-2 border-t border-ink/20 lg:col-span-4">
            <div className="border-r border-ink/20 py-4 pr-4">
              <dd className="type-display text-[clamp(3.5rem,6vw,5.5rem)] text-ink">{pad(clusters.length)}</dd>
              <dt className="label-mono mt-2 text-muted">Clusters</dt>
            </div>
            <div className="py-4 pl-4">
              <dd className="type-display text-[clamp(3.5rem,6vw,5.5rem)] text-accent">{pad(serviceCount)}</dd>
              <dt className="label-mono mt-2 text-muted">Services</dt>
            </div>
          </dl>
        </div>
      </div>

      {use3D ? (
        <ErrorBoundary
          fallback={
            <div className={PAGE_CONTAINER}>
              <TopologyFallback2D />
            </div>
          }
        >
          {/* Full-bleed stage: the canvas runs edge to edge between two hairlines. */}
          <div
            ref={stageRef}
            data-print="hide"
            className="relative h-[min(72vh,46rem)] min-h-[26rem] border-y border-ink/15"
            onPointerDown={() => setHintVisible(false)}
          >
            <div className="absolute inset-0">
              {near && (
                <Suspense fallback={null}>
                  <TopologyScene
                    selectedClusterId={selectedClusterId}
                    onSelectCluster={handleSelectCluster}
                    controlRef={controlRef}
                    active={onScreen}
                  />
                </Suspense>
              )}
            </div>

            <span
              aria-hidden="true"
              className="label-mono pointer-events-none absolute left-5 top-4 text-muted sm:left-8 lg:left-12"
            >
              Fig. 01 / Topology
            </span>

            {/* Interaction hint -- hidden after the first interaction or 5s */}
            {hintVisible && (
              <p className="label-mono pointer-events-none absolute bottom-4 left-5 z-10 bg-ink px-3 py-2 text-canvas sm:left-8 lg:left-12">
                Drag to rotate. Click a cluster to explore.
              </p>
            )}

            {/* Manual controls */}
            <TopologyControls controlRef={controlRef} />
          </div>

          {/* Cluster index: one numbered cell per cluster, flush under the stage. */}
          <div className="grid grid-cols-2 border-b border-ink/15 sm:grid-cols-3 lg:grid-cols-6">
            {clusters.map((cluster, index) => {
              const isSelected = selectedClusterId === cluster.id;
              return (
                <button
                  key={cluster.id}
                  type="button"
                  aria-pressed={isSelected}
                  className={`group flex min-h-20 flex-col justify-between gap-3 border-r border-t border-ink/15 px-5 py-4 text-left transition-colors duration-300 touch-manipulation sm:px-6 lg:border-t-0 ${
                    isSelected ? 'bg-accent text-on-accent' : 'text-ink hover:bg-accent hover:text-on-accent'
                  }`}
                  onClick={() => showCluster(isSelected ? null : cluster.id)}
                >
                  <span className="label-mono flex items-center justify-between">
                    <span aria-hidden="true">{pad(index + 1)}</span>
                    <span className="opacity-70">{cluster.services.length}</span>
                  </span>
                  <span className="type-display text-xl leading-none sm:text-2xl">{cluster.label}</span>
                </button>
              );
            })}
          </div>

          {/* Detail panel -- regular HTML below the stage so it is never clipped */}
          {selectedCluster && (
            <div className={`${PAGE_CONTAINER} pb-4`}>
              <FallbackDetail cluster={selectedCluster} allClusters={clusters} onClose={() => showCluster(null)} />
            </div>
          )}
        </ErrorBoundary>
      ) : (
        <div className={PAGE_CONTAINER}>
          <TopologyFallback2D />
        </div>
      )}

      {/* Every cluster's services, readable without a click, in either branch. */}
      <div className={`${PAGE_CONTAINER} pb-14 pt-8 md:pb-24 md:pt-10`}>
        <TopologyText />
      </div>
    </section>
  );
}
