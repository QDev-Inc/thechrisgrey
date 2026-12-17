import type { TopologyControlHandle } from './TopologyScene';
import Icon from '../icons/Icon';

interface TopologyControlsProps {
  controlRef: React.MutableRefObject<TopologyControlHandle | null>;
}

function ControlButton({ label, icon, onClick }: { label: string; icon: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="flex size-11 items-center justify-center text-ink transition-colors duration-200 hover:bg-accent hover:text-on-accent touch-manipulation"
      onClick={onClick}
    >
      <Icon name={icon} style={{ fontSize: '18px' }} />
    </button>
  );
}

export function TopologyControls({ controlRef }: TopologyControlsProps) {
  return (
    <div className="absolute bottom-4 right-5 z-10 flex items-center border border-ink/25 bg-canvas sm:right-8 lg:right-12">
      <ControlButton label="Zoom in" icon="add" onClick={() => controlRef.current?.zoomBy(2)} />
      <ControlButton label="Zoom out" icon="remove" onClick={() => controlRef.current?.zoomBy(-2)} />
      <div className="h-11 w-px bg-ink/25" />
      <ControlButton label="Rotate left" icon="rotate_left" onClick={() => controlRef.current?.rotateBy(-45)} />
      <ControlButton label="Rotate right" icon="rotate_right" onClick={() => controlRef.current?.rotateBy(45)} />
      <div className="h-11 w-px bg-ink/25" />
      <ControlButton label="Reset view" icon="restart_alt" onClick={() => controlRef.current?.reset()} />
    </div>
  );
}
