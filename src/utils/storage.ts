import { DEFAULT_TERRARIUM_STATE } from '../data/catalog';
import type { TerrariumPreset, TerrariumState } from '../types/terrarium';

const STATE_KEY = 'verdant_glass_state_v1';
const PRESETS_KEY = 'verdant_glass_presets_v1';

export function cloneState(state: TerrariumState): TerrariumState {
  return {
    environment: { ...state.environment },
    plants: state.plants.map((p) => ({ ...p })),
    creatures: state.creatures.map((c) => ({ ...c })),
  };
}

export function loadSavedState(): TerrariumState {
  try {
    const raw = window.localStorage.getItem(STATE_KEY);
    if (!raw) return cloneState(DEFAULT_TERRARIUM_STATE);
    const parsed = JSON.parse(raw) as Partial<TerrariumState>;
    if (!parsed.environment || !Array.isArray(parsed.plants) || !Array.isArray(parsed.creatures)) {
      return cloneState(DEFAULT_TERRARIUM_STATE);
    }
    return {
      environment: {
        ...DEFAULT_TERRARIUM_STATE.environment,
        ...parsed.environment,
      },
      plants: parsed.plants,
      creatures: parsed.creatures,
    };
  } catch {
    return cloneState(DEFAULT_TERRARIUM_STATE);
  }
}

export function saveCurrentState(state: TerrariumState): void {
  try {
    window.localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadUserPresets(): TerrariumPreset[] {
  try {
    const raw = window.localStorage.getItem(PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is TerrariumPreset =>
        item &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        item.state &&
        typeof item.state === 'object'
    );
  } catch {
    return [];
  }
}

export function saveUserPresets(presets: TerrariumPreset[]): void {
  try {
    window.localStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
  } catch {
    // Ignore storage quota errors
  }
}
