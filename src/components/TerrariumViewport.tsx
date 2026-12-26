import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { TerrariumEngine } from '../three/TerrariumEngine';
import type { EditorTool, SelectedEntity, TerrariumState } from '../types/terrarium';

export interface TerrariumViewportHandle {
  triggerMist: () => void;
  resetCamera: () => void;
  captureSnapshot: () => string | null;
}

interface TerrariumViewportProps {
  state: TerrariumState;
  tool: EditorTool;
  selected: SelectedEntity | null;
  onSelectEntity: (entity: SelectedEntity | null) => void;
  onPlaceAt: (x: number, z: number) => void;
}

export const TerrariumViewport = forwardRef<TerrariumViewportHandle, TerrariumViewportProps>(
  function TerrariumViewport({ state, tool, selected, onSelectEntity, onPlaceAt }, ref) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const engineRef = useRef<TerrariumEngine | null>(null);
    const callbacksRef = useRef({ onSelectEntity, onPlaceAt });
    const latestPropsRef = useRef({ state, tool, selected });

    callbacksRef.current = { onSelectEntity, onPlaceAt };
    latestPropsRef.current = { state, tool, selected };

    useImperativeHandle(ref, () => ({
      triggerMist: () => engineRef.current?.triggerMist(),
      resetCamera: () => engineRef.current?.resetCamera(),
      captureSnapshot: () => engineRef.current?.captureSnapshot() ?? null,
    }));

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const engine = new TerrariumEngine(container, {
        onSelectEntity: (entity) => callbacksRef.current.onSelectEntity(entity),
        onPlaceAt: (x, z) => callbacksRef.current.onPlaceAt(x, z),
      });
      engineRef.current = engine;
      engine.syncState(
        latestPropsRef.current.state,
        latestPropsRef.current.tool,
        latestPropsRef.current.selected
      );

      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    }, []);

    useEffect(() => {
      engineRef.current?.syncState(state, tool, selected);
    }, [state, tool, selected]);

    return (
      <div
        ref={mountRef}
        className="absolute inset-0 h-full w-full select-none overflow-hidden"
        aria-label="Interactive 3D terrarium canvas"
      />
    );
  }
);
