import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useWorldLens } from '../hooks/useWorldLens';
import { useWorldLensPlace } from '../hooks/useWorldLensPlace';
import type { WorldLensLayerInput } from '../utils/worldLensLayerOps';
import type { WorldLensPlaceRef } from '../utils/worldLensPlace';
import { WorldLensLegend } from './WorldLensLegend';
import { WorldLensPlaceSheet } from './WorldLensPlaceSheet';
import { WorldLensSection } from './WorldLensSection';

/**
 * The World Lens chrome, loaded on demand by the shell: owns the lens state,
 * portals the section into the left panel's slot, draws the legend, and hands
 * the canvas what to shade.
 */
type Props = {
  /** Where the section goes inside the sidebar; null until the panel mounts. */
  slot: HTMLElement | null;
  /** Shown countries with no reading, measured by the canvas. */
  noDataCount: number | null;
  onLayerInput: (input: WorldLensLayerInput) => void;
  /** The shaded country last clicked; null when the filters are back. */
  clickedPlace: WorldLensPlaceRef | null;
  onBack: () => void;
  onSelectResponder: (id: string) => void;
  /** The place sheet's map_focus camera, handed up once per opened place. */
  onCamera: (camera: { center: [number, number]; zoom: number }) => void;
};

export default function WorldLens({
  slot,
  noDataCount,
  onLayerInput,
  clickedPlace,
  onBack,
  onSelectResponder,
  onCamera,
}: Props) {
  const lens = useWorldLens();
  const { option, readings, status } = lens;
  const place = useWorldLensPlace(clickedPlace);
  const declaredPlaceIds = place.state.report?.declaredPlaceIds;
  useEffect(() => {
    onLayerInput({ option, readings, shaded: status === 'ready', declaredPlaceIds });
  }, [option, readings, status, declaredPlaceIds, onLayerInput]);
  const camera = place.state.report?.camera ?? null;
  useEffect(() => {
    if (camera) onCamera(camera);
  }, [camera, onCamera]);
  return (
    <>
      {place.state.place ? (
        <WorldLensPlaceSheet
          state={place.state}
          activeCode={lens.code}
          onBack={onBack}
          onRetry={place.retry}
          onToggleFollow={place.toggleFollow}
          onCompare={place.startCompare}
          onSelectResponder={onSelectResponder}
        />
      ) : null}
      {slot
        ? createPortal(
            <WorldLensSection
              code={lens.code}
              option={option}
              status={status}
              summary={lens.summary}
              note={lens.note}
              select={lens.select}
              retry={lens.retry}
            />,
            slot,
          )
        : null}
      <WorldLensLegend
        option={option}
        status={status}
        summary={lens.summary}
        noDataCount={noDataCount}
        onClose={() => lens.select(null)}
      />
    </>
  );
}
