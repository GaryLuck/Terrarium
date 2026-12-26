import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ControlDock } from './components/ControlDock';
import {
  TerrariumViewport,
  type TerrariumViewportHandle,
} from './components/TerrariumViewport';
import {
  BUILT_IN_PRESETS,
  CREATURE_CATALOG,
  DEFAULT_TERRARIUM_STATE,
  PLANT_CATALOG,
} from './data/catalog';
import type {
  CreatureItem,
  CreatureSpecies,
  DockTab,
  EditorTool,
  EnvironmentSettings,
  PlantItem,
  PlantSpecies,
  SelectedEntity,
  TerrariumPreset,
  TerrariumState,
} from './types/terrarium';
import {
  cloneState,
  loadSavedState,
  loadUserPresets,
  saveCurrentState,
  saveUserPresets,
} from './utils/storage';

let idCounter = 1;
function makeId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

export default function App() {
  const viewportRef = useRef<TerrariumViewportHandle | null>(null);
  const toastTimerRef = useRef<number>(0);

  const [state, setState] = useState<TerrariumState>(() => loadSavedState());
  const [userPresets, setUserPresets] = useState<TerrariumPreset[]>(() =>
    loadUserPresets()
  );
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<DockTab>('plants');
  const [tool, setTool] = useState<EditorTool>('inspect');
  const [selected, setSelected] = useState<SelectedEntity | null>(null);

  const [plantSpeciesToPlace, setPlantSpeciesToPlace] =
    useState<PlantSpecies>('fern');
  const [plantColorToPlace, setPlantColorToPlace] = useState<string>(
    PLANT_CATALOG.fern.defaultColor
  );
  const [creatureSpeciesToPlace, setCreatureSpeciesToPlace] =
    useState<CreatureSpecies>('frog');
  const [creatureColorToPlace, setCreatureColorToPlace] = useState<string>(
    CREATURE_CATALOG.frog.defaultColor
  );
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    window.clearTimeout(toastTimerRef.current);
    setToast(msg);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  // Persist current terrarium state automatically to localStorage
  useEffect(() => {
    saveCurrentState(state);
  }, [state]);

  useEffect(() => {
    saveUserPresets(userPresets);
  }, [userPresets]);

  // Derived selected item references
  const selectedPlant = useMemo(
    () =>
      selected?.kind === 'plant'
        ? state.plants.find((p) => p.id === selected.id) ?? null
        : null,
    [selected, state.plants]
  );

  const selectedCreature = useMemo(
    () =>
      selected?.kind === 'creature'
        ? state.creatures.find((c) => c.id === selected.id) ?? null
        : null,
    [selected, state.creatures]
  );

  const handleSelectPlantSpecies = useCallback((species: PlantSpecies) => {
    setPlantSpeciesToPlace(species);
    setPlantColorToPlace(PLANT_CATALOG[species].defaultColor);
    setSelected(null);
  }, []);

  const handleSelectCreatureSpecies = useCallback((species: CreatureSpecies) => {
    setCreatureSpeciesToPlace(species);
    setCreatureColorToPlace(CREATURE_CATALOG[species].defaultColor);
    setSelected(null);
  }, []);

  const handleUpdateEnvironment = useCallback(
    (patch: Partial<EnvironmentSettings>) => {
      setState((prev) => ({
        ...prev,
        environment: { ...prev.environment, ...patch },
      }));
    },
    []
  );

  const handlePlaceAt = useCallback(
    (x: number, z: number) => {
      if (tool === 'place-plant') {
        const spec = PLANT_CATALOG[plantSpeciesToPlace];
        const newPlant: PlantItem = {
          id: makeId('p'),
          species: plantSpeciesToPlace,
          x,
          z,
          rotation: Math.random() * Math.PI * 2,
          scale: spec.defaultScale,
          color: plantColorToPlace,
          accentColor: spec.defaultAccent,
          density: spec.defaultDensity,
        };
        setState((prev) => ({ ...prev, plants: [...prev.plants, newPlant] }));
        setSelected({ kind: 'plant', id: newPlant.id });
        showToast(`Planted ${spec.name}`);
      } else if (tool === 'place-creature') {
        const spec = CREATURE_CATALOG[creatureSpeciesToPlace];
        const chosenName =
          spec.defaultNames[Math.floor(Math.random() * spec.defaultNames.length)];
        const newCreature: CreatureItem = {
          id: makeId('c'),
          species: creatureSpeciesToPlace,
          x,
          z,
          scale: spec.defaultScale,
          color: creatureColorToPlace,
          accentColor: spec.defaultAccent,
          speed: spec.defaultSpeed,
          name: chosenName,
        };
        setState((prev) => ({
          ...prev,
          creatures: [...prev.creatures, newCreature],
        }));
        setSelected({ kind: 'creature', id: newCreature.id });
        showToast(`Released ${chosenName} (${spec.name})`);
      }
    },
    [
      tool,
      plantSpeciesToPlace,
      plantColorToPlace,
      creatureSpeciesToPlace,
      creatureColorToPlace,
      showToast,
    ]
  );

  const handleUpdatePlant = useCallback(
    (id: string, patch: Partial<PlantItem>) => {
      setState((prev) => ({
        ...prev,
        plants: prev.plants.map((p) => (p.id === id ? { ...p, ...patch } : p)),
      }));
    },
    []
  );

  const handleUpdateCreature = useCallback(
    (id: string, patch: Partial<CreatureItem>) => {
      setState((prev) => ({
        ...prev,
        creatures: prev.creatures.map((c) =>
          c.id === id ? { ...c, ...patch } : c
        ),
      }));
    },
    []
  );

  const handleRemoveSelected = useCallback(() => {
    if (!selected) return;
    setState((prev) => ({
      ...prev,
      plants:
        selected.kind === 'plant'
          ? prev.plants.filter((p) => p.id !== selected.id)
          : prev.plants,
      creatures:
        selected.kind === 'creature'
          ? prev.creatures.filter((c) => c.id !== selected.id)
          : prev.creatures,
    }));
    setSelected(null);
    showToast('Removed from terrarium');
  }, [selected, showToast]);

  const handleMist = useCallback(() => {
    viewportRef.current?.triggerMist();
    setState((prev) => ({
      ...prev,
      environment: {
        ...prev.environment,
        humidity: Math.min(1, Number((prev.environment.humidity + 0.14).toFixed(2))),
      },
    }));
    showToast('Misted terrarium');
  }, [showToast]);

  const handleSnapshot = useCallback(() => {
    const dataUrl = viewportRef.current?.captureSnapshot();
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `verdant-glass-${Date.now()}.png`;
    link.click();
    showToast('Saved snapshot');
  }, [showToast]);

  const handleLoadPreset = useCallback(
    (preset: TerrariumPreset) => {
      setState(cloneState(preset.state));
      setSelected(null);
      setTool('inspect');
      showToast(`Loaded ${preset.name}`);
    },
    [showToast]
  );

  const handleSavePreset = useCallback(
    (name: string) => {
      const preset: TerrariumPreset = {
        id: makeId('preset'),
        name,
        subtitle: `${state.plants.length} plants · ${state.creatures.length} creatures`,
        isBuiltIn: false,
        updatedAt: Date.now(),
        state: cloneState(state),
      };
      setUserPresets((prev) => [preset, ...prev]);
      showToast(`Saved "${name}"`);
    },
    [state, showToast]
  );

  const handleDeletePreset = useCallback(
    (id: string) => {
      setUserPresets((prev) => prev.filter((p) => p.id !== id));
      showToast('Deleted preset');
    },
    [showToast]
  );

  const handleResetDefault = useCallback(() => {
    setState(cloneState(DEFAULT_TERRARIUM_STATE));
    setSelected(null);
    setTool('inspect');
    viewportRef.current?.resetCamera();
    showToast('Reset to Cloud Forest');
  }, [showToast]);

  // Keyboard shortcuts: H hides dock, Escape exits placement/selection, Delete removes selected
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((c) => !c);
      } else if (e.key === 'Escape') {
        setTool('inspect');
        setSelected(null);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected) {
        handleRemoveSelected();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selected, handleRemoveSelected]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#171b18]">
      {/* Full-bleed 3D WebGL Canvas */}
      <TerrariumViewport
        ref={viewportRef}
        state={state}
        tool={tool}
        selected={selected}
        onSelectEntity={(entity) => {
          setSelected(entity);
          if (entity) setDockCollapsed(false);
        }}
        onPlaceAt={handlePlaceAt}
      />

      {/* Minimal Top-Left Wordmark & Quiet Unboxed Metadata */}
      <header className="pointer-events-none fixed left-6 top-5 z-10 select-none">
        <h1
          className="text-2xl font-normal tracking-tight text-[#f0f4ef] leading-none"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Verdant Glass
        </h1>
        <p className="mt-1.5 flex items-center gap-2 text-xs text-[#b5c2b3]/85 tabular-nums">
          <span>{state.plants.length} plants</span>
          <span aria-hidden="true">·</span>
          <span>{state.creatures.length} creatures</span>
          <span aria-hidden="true">·</span>
          <span>{Math.round(state.environment.humidity * 100)}% humidity</span>
        </p>
      </header>

      {/* Subtle centered action toast (solid rgba surface, zero pulsing dots) */}
      {toast && (
        <div
          role="status"
          className="pointer-events-none fixed left-1/2 top-5 z-30 -translate-x-1/2 rounded-lg border border-[#eef2ec]/15 bg-[#151a17]/95 px-3.5 py-1.5 text-xs font-medium text-[#e4ebe2] shadow-lg"
        >
          {toast}
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock */}
      <ControlDock
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((c) => !c)}
        activeTab={activeTab}
        onChangeTab={(tab) => {
          setActiveTab(tab);
          if (tab !== 'plants' && tab !== 'creatures') {
            setTool('inspect');
          }
        }}
        tool={tool}
        onChangeTool={setTool}
        plantSpeciesToPlace={plantSpeciesToPlace}
        onSelectPlantSpecies={handleSelectPlantSpecies}
        plantColorToPlace={plantColorToPlace}
        onSelectPlantColor={setPlantColorToPlace}
        creatureSpeciesToPlace={creatureSpeciesToPlace}
        onSelectCreatureSpecies={handleSelectCreatureSpecies}
        creatureColorToPlace={creatureColorToPlace}
        onSelectCreatureColor={setCreatureColorToPlace}
        environment={state.environment}
        onUpdateEnvironment={handleUpdateEnvironment}
        onMist={handleMist}
        onResetCamera={() => viewportRef.current?.resetCamera()}
        onSnapshot={handleSnapshot}
        selected={selected}
        selectedPlant={selectedPlant}
        selectedCreature={selectedCreature}
        onUpdatePlant={handleUpdatePlant}
        onUpdateCreature={handleUpdateCreature}
        onRemoveSelected={handleRemoveSelected}
        onClearSelection={() => setSelected(null)}
        builtInPresets={BUILT_IN_PRESETS}
        userPresets={userPresets}
        onLoadPreset={handleLoadPreset}
        onSavePreset={handleSavePreset}
        onDeletePreset={handleDeletePreset}
        onResetDefault={handleResetDefault}
      />
    </main>
  );
}
