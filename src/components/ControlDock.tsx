import { useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Droplets,
  Eye,
  EyeOff,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  CREATURE_CATALOG,
  CREATURE_SPECIES_LIST,
  MOOD_OPTIONS,
  PLANT_CATALOG,
  PLANT_SPECIES_LIST,
  SUBSTRATE_OPTIONS,
  VESSEL_OPTIONS,
} from '../data/catalog';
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
} from '../types/terrarium';

interface ControlDockProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  activeTab: DockTab;
  onChangeTab: (tab: DockTab) => void;
  tool: EditorTool;
  onChangeTool: (tool: EditorTool) => void;
  plantSpeciesToPlace: PlantSpecies;
  onSelectPlantSpecies: (s: PlantSpecies) => void;
  plantColorToPlace: string;
  onSelectPlantColor: (hex: string) => void;
  creatureSpeciesToPlace: CreatureSpecies;
  onSelectCreatureSpecies: (s: CreatureSpecies) => void;
  creatureColorToPlace: string;
  onSelectCreatureColor: (hex: string) => void;
  environment: EnvironmentSettings;
  onUpdateEnvironment: (patch: Partial<EnvironmentSettings>) => void;
  onMist: () => void;
  onResetCamera: () => void;
  onSnapshot: () => void;
  selected: SelectedEntity | null;
  selectedPlant: PlantItem | null;
  selectedCreature: CreatureItem | null;
  onUpdatePlant: (id: string, patch: Partial<PlantItem>) => void;
  onUpdateCreature: (id: string, patch: Partial<CreatureItem>) => void;
  onRemoveSelected: () => void;
  onClearSelection: () => void;
  builtInPresets: TerrariumPreset[];
  userPresets: TerrariumPreset[];
  onLoadPreset: (preset: TerrariumPreset) => void;
  onSavePreset: (name: string) => void;
  onDeletePreset: (id: string) => void;
  onResetDefault: () => void;
}

const TABS: Array<{ id: DockTab; label: string }> = [
  { id: 'plants', label: 'Plants' },
  { id: 'creatures', label: 'Creatures' },
  { id: 'habitat', label: 'Habitat' },
  { id: 'presets', label: 'Presets' },
];

export function ControlDock(props: ControlDockProps) {
  const {
    collapsed,
    onToggleCollapse,
    activeTab,
    onChangeTab,
    tool,
    onChangeTool,
    plantSpeciesToPlace,
    onSelectPlantSpecies,
    plantColorToPlace,
    onSelectPlantColor,
    creatureSpeciesToPlace,
    onSelectCreatureSpecies,
    creatureColorToPlace,
    onSelectCreatureColor,
    environment,
    onUpdateEnvironment,
    onMist,
    onResetCamera,
    onSnapshot,
    selected,
    selectedPlant,
    selectedCreature,
    onUpdatePlant,
    onUpdateCreature,
    onRemoveSelected,
    onClearSelection,
    builtInPresets,
    userPresets,
    onLoadPreset,
    onSavePreset,
    onDeletePreset,
    onResetDefault,
  } = props;

  const [presetName, setPresetName] = useState('');

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = presetName.trim();
    if (!trimmed) return;
    onSavePreset(trimmed);
    setPresetName('');
  };

  const activePlantSpec = PLANT_CATALOG[plantSpeciesToPlace];
  const activeCreatureSpec = CREATURE_CATALOG[creatureSpeciesToPlace];

  return (
    <div
      className={`pointer-events-none fixed bottom-4 left-1/2 z-20 flex w-[min(920px,95vw)] -translate-x-1/2 flex-col items-center transition-transform duration-300 ease-out ${
        collapsed ? 'translate-y-[calc(100%-36px)]' : 'translate-y-0'
      }`}
    >
      {/* Collapse / Expand tab attached cleanly to the top edge of the dock */}
      <button
        type="button"
        onClick={onToggleCollapse}
        className="pointer-events-auto mb-1 inline-flex h-8 items-center gap-1.5 rounded-t-lg border border-b-0 border-[#eef2ec]/15 bg-[#151a17]/95 px-3.5 text-xs font-medium text-[#dce4da] transition-colors hover:bg-[#1e2621] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8cc596] whitespace-nowrap shrink-0"
        title="Toggle controls (H)"
      >
        {collapsed ? (
          <>
            <ChevronUp className="h-3.5 w-3.5" />
            Show Controls
          </>
        ) : (
          <>
            <ChevronDown className="h-3.5 w-3.5" />
            Hide Controls
          </>
        )}
      </button>

      {/* Main unified bottom dock container — solid rgba surface (no backdrop-filter over WebGL) */}
      <div className="pointer-events-auto w-full rounded-xl border border-[#eef2ec]/15 bg-[#141916]/95 shadow-[0_14px_40px_rgba(0,0,0,0.48)]">
        {/* Contextual Selected Organism Inspector row */}
        {selected && (selectedPlant || selectedCreature) && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[#eef2ec]/10 bg-[#1c241f] px-4 py-2 rounded-t-xl">
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-xs font-semibold text-[#eef2ec] whitespace-nowrap shrink-0">
                {selectedPlant
                  ? PLANT_CATALOG[selectedPlant.species].name
                  : selectedCreature
                  ? `${selectedCreature.name} · ${CREATURE_CATALOG[selectedCreature.species].name}`
                  : ''}
              </span>
              <span className="h-3.5 w-px bg-[#eef2ec]/15" aria-hidden="true" />
              {/* Primary Color Swatches */}
              <div className="flex items-center gap-1.5">
                {(selectedPlant
                  ? PLANT_CATALOG[selectedPlant.species].colorSwatches
                  : CREATURE_CATALOG[selectedCreature!.species].colorSwatches
                ).map((hex) => {
                  const active =
                    (selectedPlant?.color ?? selectedCreature?.color) === hex;
                  return (
                    <button
                      key={hex}
                      type="button"
                      onClick={() =>
                        selectedPlant
                          ? onUpdatePlant(selectedPlant.id, { color: hex })
                          : onUpdateCreature(selectedCreature!.id, { color: hex })
                      }
                      aria-label={`Set color ${hex}`}
                      className={`h-4 w-4 rounded-full border transition-transform ${
                        active
                          ? 'scale-115 border-white ring-1 ring-[#8cc596]'
                          : 'border-white/25 hover:scale-110'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  );
                })}
              </div>
              <span className="h-3.5 w-px bg-[#eef2ec]/15 hidden sm:block" aria-hidden="true" />
              {/* Accent Color Swatches */}
              <div className="hidden sm:flex items-center gap-1.5">
                {(selectedPlant
                  ? PLANT_CATALOG[selectedPlant.species].accentSwatches
                  : CREATURE_CATALOG[selectedCreature!.species].accentSwatches
                ).map((hex) => {
                  const active =
                    (selectedPlant?.accentColor ?? selectedCreature?.accentColor) === hex;
                  return (
                    <button
                      key={hex}
                      type="button"
                      onClick={() =>
                        selectedPlant
                          ? onUpdatePlant(selectedPlant.id, { accentColor: hex })
                          : onUpdateCreature(selectedCreature!.id, { accentColor: hex })
                      }
                      aria-label={`Set accent ${hex}`}
                      className={`h-3.5 w-3.5 rounded-sm border transition-transform ${
                        active
                          ? 'scale-115 border-white'
                          : 'border-white/25 hover:scale-110'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-3.5">
              {/* Size slider */}
              <label className="flex items-center gap-2 text-xs text-[#b8c4b6] whitespace-nowrap">
                Size
                <input
                  type="range"
                  className="vg-slider w-20"
                  min={
                    selectedPlant
                      ? PLANT_CATALOG[selectedPlant.species].minScale
                      : CREATURE_CATALOG[selectedCreature!.species].minScale
                  }
                  max={
                    selectedPlant
                      ? PLANT_CATALOG[selectedPlant.species].maxScale
                      : CREATURE_CATALOG[selectedCreature!.species].maxScale
                  }
                  step={0.05}
                  value={selectedPlant?.scale ?? selectedCreature!.scale}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    if (selectedPlant) onUpdatePlant(selectedPlant.id, { scale: val });
                    else onUpdateCreature(selectedCreature!.id, { scale: val });
                  }}
                />
              </label>

              {/* Density (plant) or Speed (creature) */}
              {selectedPlant ? (
                <label className="hidden md:flex items-center gap-2 text-xs text-[#b8c4b6] whitespace-nowrap">
                  {PLANT_CATALOG[selectedPlant.species].densityLabel}
                  <input
                    type="range"
                    className="vg-slider w-16"
                    min={0.5}
                    max={1.5}
                    step={0.05}
                    value={selectedPlant.density}
                    onChange={(e) =>
                      onUpdatePlant(selectedPlant.id, { density: parseFloat(e.target.value) })
                    }
                  />
                </label>
              ) : (
                <label className="hidden md:flex items-center gap-2 text-xs text-[#b8c4b6] whitespace-nowrap">
                  Speed
                  <input
                    type="range"
                    className="vg-slider w-16"
                    min={0.4}
                    max={1.8}
                    step={0.05}
                    value={selectedCreature!.speed}
                    onChange={(e) =>
                      onUpdateCreature(selectedCreature!.id, { speed: parseFloat(e.target.value) })
                    }
                  />
                </label>
              )}

              <button
                type="button"
                onClick={onRemoveSelected}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-[#e07a6e]/35 bg-[#e07a6e]/12 px-2.5 text-xs font-medium text-[#f2a69d] transition-colors hover:bg-[#e07a6e]/25 whitespace-nowrap shrink-0"
                title="Remove selected item (Delete)"
              >
                <Trash2 className="h-3 w-3" />
                Remove
              </button>
              <button
                type="button"
                onClick={onClearSelection}
                aria-label="Close inspector"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#9aa898] hover:bg-[#eef2ec]/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Header Row: Segmented Tabs + Quick Environment Actions */}
        <div className="flex items-center justify-between gap-3 border-b border-[#eef2ec]/10 px-3 py-2">
          <div className="flex items-center gap-1" role="tablist" aria-label="Editor sections">
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onChangeTab(tab.id)}
                  className={`h-8 rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8cc596] ${
                    active
                      ? 'bg-[#2a362e] text-[#eef2ec]'
                      : 'text-[#9aa898] hover:bg-[#eef2ec]/8 hover:text-[#eef2ec]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onMist}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#8cc596]/30 bg-[#8cc596]/14 px-3 text-xs font-medium text-[#b9e0bf] transition-colors hover:bg-[#8cc596]/24 whitespace-nowrap shrink-0"
              title="Mist inside the terrarium"
            >
              <Droplets className="h-3.5 w-3.5" />
              Mist
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateEnvironment({ glassVisible: !environment.glassVisible })
              }
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#eef2ec]/12 px-2.5 text-xs font-medium text-[#c2cec0] transition-colors hover:bg-[#eef2ec]/10 hover:text-white whitespace-nowrap shrink-0"
              title="Toggle glass enclosure"
            >
              {environment.glassVisible ? (
                <Eye className="h-3.5 w-3.5" />
              ) : (
                <EyeOff className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">Glass</span>
            </button>
            <button
              type="button"
              onClick={onResetCamera}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#eef2ec]/12 text-[#c2cec0] transition-colors hover:bg-[#eef2ec]/10 hover:text-white shrink-0"
              title="Reset view (double-click canvas)"
              aria-label="Reset camera view"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onSnapshot}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#eef2ec]/12 px-2.5 text-xs font-medium text-[#c2cec0] transition-colors hover:bg-[#eef2ec]/10 hover:text-white whitespace-nowrap shrink-0"
              title="Save PNG snapshot"
            >
              <Camera className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Save Photo</span>
            </button>
          </div>
        </div>

        {/* Active Tab Content Row (compact single-band height) */}
        <div className="vg-scroll overflow-x-auto px-3.5 py-2.5">
          {activeTab === 'plants' && (
            <div className="flex items-center justify-between gap-4 min-w-max">
              <div className="flex items-center gap-1.5">
                {PLANT_SPECIES_LIST.map((sp) => {
                  const isActive =
                    tool === 'place-plant' && plantSpeciesToPlace === sp.id;
                  return (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => {
                        if (isActive) {
                          onChangeTool('inspect');
                        } else {
                          onSelectPlantSpecies(sp.id);
                          onChangeTool('place-plant');
                        }
                      }}
                      className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        isActive
                          ? 'border-[#8cc596] bg-[#28382c] text-white'
                          : 'border-[#eef2ec]/12 bg-[#1c231e] text-[#cbd6c9] hover:border-[#eef2ec]/28 hover:text-white'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: sp.defaultColor }}
                      />
                      {sp.name}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2.5 pl-2 border-l border-[#eef2ec]/10">
                <span className="text-xs text-[#9aa898] whitespace-nowrap">
                  {tool === 'place-plant' ? 'Click soil to place' : 'Pick a plant'}
                </span>
                <div className="flex items-center gap-1">
                  {activePlantSpec.colorSwatches.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => onSelectPlantColor(hex)}
                      aria-label={`Plant color ${hex}`}
                      className={`h-4 w-4 rounded-full border transition-transform ${
                        plantColorToPlace === hex
                          ? 'scale-115 border-white'
                          : 'border-white/20 hover:scale-110'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
                {tool === 'place-plant' && (
                  <button
                    type="button"
                    onClick={() => onChangeTool('inspect')}
                    className="h-7 rounded-md border border-[#eef2ec]/15 px-2.5 text-xs text-[#dce4da] hover:bg-[#eef2ec]/10 whitespace-nowrap"
                  >
                    Done
                  </button>
                )}
              </div>
            </div>
          )}

          {activeTab === 'creatures' && (
            <div className="flex items-center justify-between gap-4 min-w-max">
              <div className="flex items-center gap-1.5">
                {CREATURE_SPECIES_LIST.map((sp) => {
                  const isActive =
                    tool === 'place-creature' && creatureSpeciesToPlace === sp.id;
                  return (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => {
                        if (isActive) {
                          onChangeTool('inspect');
                        } else {
                          onSelectCreatureSpecies(sp.id);
                          onChangeTool('place-creature');
                        }
                      }}
                      className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        isActive
                          ? 'border-[#8cc596] bg-[#28382c] text-white'
                          : 'border-[#eef2ec]/12 bg-[#1c231e] text-[#cbd6c9] hover:border-[#eef2ec]/28 hover:text-white'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: sp.defaultColor }}
                      />
                      {sp.name}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2.5 pl-2 border-l border-[#eef2ec]/10">
                <span className="text-xs text-[#9aa898] whitespace-nowrap">
                  {tool === 'place-creature' ? 'Click soil to release' : 'Select creature'}
                </span>
                <div className="flex items-center gap-1">
                  {activeCreatureSpec.colorSwatches.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => onSelectCreatureColor(hex)}
                      aria-label={`Creature color ${hex}`}
                      className={`h-4 w-4 rounded-full border transition-transform ${
                        creatureColorToPlace === hex
                          ? 'scale-115 border-white'
                          : 'border-white/20 hover:scale-110'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
                {tool === 'place-creature' && (
                  <button
                    type="button"
                    onClick={() => onChangeTool('inspect')}
                    className="h-7 rounded-md border border-[#eef2ec]/15 px-2.5 text-xs text-[#dce4da] hover:bg-[#eef2ec]/10 whitespace-nowrap"
                  >
                    Done
                  </button>
                )}
              </div>
            </div>
          )}

          {activeTab === 'habitat' && (
            <div className="flex items-center gap-5 min-w-max">
              {/* Vessel shape */}
              <div className="flex items-center gap-1">
                {VESSEL_OPTIONS.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onUpdateEnvironment({ vessel: v.id })}
                    className={`h-8 rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      environment.vessel === v.id
                        ? 'bg-[#2a362e] text-white border border-[#8cc596]/60'
                        : 'border border-[#eef2ec]/10 bg-[#1c231e] text-[#b8c4b6] hover:text-white'
                    }`}
                  >
                    {v.name}
                  </button>
                ))}
              </div>

              <span className="h-5 w-px bg-[#eef2ec]/12" aria-hidden="true" />

              {/* Lighting Mood */}
              <div className="flex items-center gap-1">
                {MOOD_OPTIONS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onUpdateEnvironment({ mood: m.id })}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      environment.mood === m.id
                        ? 'bg-[#2a362e] text-white border border-[#8cc596]/60'
                        : 'border border-[#eef2ec]/10 bg-[#1c231e] text-[#b8c4b6] hover:text-white'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: m.swatch }}
                    />
                    {m.name}
                  </button>
                ))}
              </div>

              <span className="h-5 w-px bg-[#eef2ec]/12" aria-hidden="true" />

              {/* Substrate & Pond */}
              <div className="flex items-center gap-1">
                {SUBSTRATE_OPTIONS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onUpdateEnvironment({ substrate: s.id })}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      environment.substrate === s.id
                        ? 'bg-[#2a362e] text-white border border-[#8cc596]/60'
                        : 'border border-[#eef2ec]/10 bg-[#1c231e] text-[#b8c4b6] hover:text-white'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: s.swatch }}
                    />
                    {s.name}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => onUpdateEnvironment({ hasPond: !environment.hasPond })}
                  className={`h-8 rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    environment.hasPond
                      ? 'bg-[#243836] text-[#9be0d4] border border-[#6cbab0]/50'
                      : 'border border-[#eef2ec]/10 bg-[#1c231e] text-[#b8c4b6] hover:text-white'
                  }`}
                >
                  Pond
                </button>
              </div>

              <span className="h-5 w-px bg-[#eef2ec]/12" aria-hidden="true" />

              {/* Humidity & Light sliders */}
              <label className="flex items-center gap-2 text-xs text-[#b8c4b6] whitespace-nowrap">
                Humidity
                <input
                  type="range"
                  className="vg-slider w-16"
                  min={0}
                  max={1}
                  step={0.05}
                  value={environment.humidity}
                  onChange={(e) =>
                    onUpdateEnvironment({ humidity: parseFloat(e.target.value) })
                  }
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-[#b8c4b6] whitespace-nowrap">
                Light
                <input
                  type="range"
                  className="vg-slider w-16"
                  min={0.5}
                  max={1.45}
                  step={0.05}
                  value={environment.lightIntensity}
                  onChange={(e) =>
                    onUpdateEnvironment({ lightIntensity: parseFloat(e.target.value) })
                  }
                />
              </label>
            </div>
          )}

          {activeTab === 'presets' && (
            <div className="flex items-center justify-between gap-4 min-w-max">
              <div className="flex items-center gap-1.5">
                {builtInPresets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onLoadPreset(p)}
                    className="h-9 rounded-lg border border-[#eef2ec]/14 bg-[#1c231e] px-3 text-xs font-medium text-[#e4ebe2] transition-colors hover:border-[#8cc596]/60 hover:bg-[#243028] whitespace-nowrap"
                  >
                    {p.name}
                  </button>
                ))}
                {userPresets.map((p) => (
                  <div
                    key={p.id}
                    className="inline-flex h-9 items-center rounded-lg border border-[#8cc596]/30 bg-[#1e2921] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => onLoadPreset(p)}
                      className="h-full px-3 text-xs font-medium text-[#e4ebe2] hover:bg-[#2a382e] whitespace-nowrap"
                    >
                      {p.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePreset(p.id)}
                      aria-label={`Delete preset ${p.name}`}
                      className="flex h-full items-center px-2 text-[#9aa898] hover:bg-[#e07a6e]/20 hover:text-[#f2a69d]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2 pl-3 border-l border-[#eef2ec]/10">
                <form onSubmit={handleSaveSubmit} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder="Save ecosystem as..."
                    maxLength={28}
                    className="h-8 w-40 rounded-md border border-[#eef2ec]/15 bg-[#101512] px-2.5 text-xs text-[#eef2ec] placeholder-[#7f8c7e] focus:border-[#8cc596] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!presetName.trim()}
                    className="inline-flex h-8 items-center gap-1 rounded-md bg-[#8cc596] px-3 text-xs font-medium text-[#111913] transition-colors hover:bg-[#a1d6aa] disabled:opacity-40 whitespace-nowrap"
                  >
                    <Save className="h-3 w-3" />
                    Save
                  </button>
                </form>
                <button
                  type="button"
                  onClick={onResetDefault}
                  className="h-8 rounded-md border border-[#eef2ec]/14 px-2.5 text-xs text-[#b8c4b6] hover:bg-[#eef2ec]/10 hover:text-white whitespace-nowrap"
                >
                  Reset
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
