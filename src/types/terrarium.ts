export type VesselShape = 'cloche' | 'wardian' | 'bowl';

export type LightingMood = 'morning' | 'golden' | 'mist' | 'night';

export type SubstrateTheme = 'forest' | 'desert' | 'bog';

export type PlantSpecies =
  | 'fern'
  | 'moss'
  | 'succulent'
  | 'bonsai'
  | 'mushroom'
  | 'bromeliad';

export type CreatureSpecies = 'frog' | 'beetle' | 'snail' | 'butterfly';

export type DockTab = 'plants' | 'creatures' | 'habitat' | 'presets';

export type EditorTool = 'inspect' | 'place-plant' | 'place-creature';

export interface PlantItem {
  id: string;
  species: PlantSpecies;
  x: number;
  z: number;
  rotation: number;
  scale: number;
  color: string;
  accentColor: string;
  density: number; // 0.5 - 1.5
}

export interface CreatureItem {
  id: string;
  species: CreatureSpecies;
  x: number;
  z: number;
  scale: number;
  color: string;
  accentColor: string;
  speed: number; // 0.4 - 1.8
  name: string;
}

export interface EnvironmentSettings {
  vessel: VesselShape;
  mood: LightingMood;
  substrate: SubstrateTheme;
  humidity: number; // 0 - 1
  lightIntensity: number; // 0.4 - 1.5
  hasPond: boolean;
  glassVisible: boolean;
}

export interface TerrariumState {
  environment: EnvironmentSettings;
  plants: PlantItem[];
  creatures: CreatureItem[];
}

export interface TerrariumPreset {
  id: string;
  name: string;
  subtitle: string;
  isBuiltIn: boolean;
  updatedAt: number;
  state: TerrariumState;
}

export interface SelectedEntity {
  kind: 'plant' | 'creature';
  id: string;
}

export interface PlantSpeciesSpec {
  id: PlantSpecies;
  name: string;
  note: string;
  defaultColor: string;
  defaultAccent: string;
  colorSwatches: string[];
  accentSwatches: string[];
  defaultScale: number;
  minScale: number;
  maxScale: number;
  defaultDensity: number;
  densityLabel: string;
}

export interface CreatureSpeciesSpec {
  id: CreatureSpecies;
  name: string;
  note: string;
  defaultColor: string;
  defaultAccent: string;
  colorSwatches: string[];
  accentSwatches: string[];
  defaultScale: number;
  minScale: number;
  maxScale: number;
  defaultSpeed: number;
  defaultNames: string[];
}
