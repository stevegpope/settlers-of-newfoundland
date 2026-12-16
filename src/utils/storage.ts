import { getPublicVictoryPoints } from '../shared/catanRules.ts';
import type { GameState, SavedGameRecord } from '../shared/types.ts';

const SAVES_KEY = 'settlers_nfld_saves_v1';
const AUTOSAVE_ID = 'autosave_latest';
const PROFILE_NAME_KEY = 'settlers_nfld_player_name';
const CLIENT_TOKEN_KEY = 'settlers_nfld_client_token';

export function getStoredPlayerName(): string {
  try {
    return localStorage.getItem(PROFILE_NAME_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredPlayerName(name: string): void {
  try {
    localStorage.setItem(PROFILE_NAME_KEY, name);
  } catch {
    // ignore
  }
}

export function getClientToken(): string {
  try {
    let token = localStorage.getItem(CLIENT_TOKEN_KEY);
    if (!token) {
      token = `tok_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(CLIENT_TOKEN_KEY, token);
    }
    return token;
  } catch {
    return `tok_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function loadSavedGames(): SavedGameRecord[] {
  try {
    const raw = localStorage.getItem(SAVES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedGameRecord[];
    if (!Array.isArray(parsed)) return [];
    return parsed.sort((a, b) => b.savedAt - a.savedAt);
  } catch {
    return [];
  }
}

function persistSaves(records: SavedGameRecord[]): void {
  try {
    localStorage.setItem(SAVES_KEY, JSON.stringify(records));
  } catch {
    // ignore quota errors
  }
}

export function buildSaveRecord(
  state: GameState,
  saveName: string,
  saveId?: string
): SavedGameRecord {
  return {
    saveId: saveId || `save_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    saveName: saveName.trim() || `Turn ${state.turnNumber} Expedition`,
    savedAt: Date.now(),
    turnNumber: state.turnNumber,
    playerSummaries: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      publicVp: getPublicVictoryPoints(state, p.id),
    })),
    state,
  };
}

export function saveGameRecord(record: SavedGameRecord): SavedGameRecord[] {
  const existing = loadSavedGames();
  const filtered = existing.filter((s) => s.saveId !== record.saveId);
  const updated = [record, ...filtered].slice(0, 20);
  persistSaves(updated);
  return updated;
}

export function autoSaveGame(state: GameState): void {
  if (state.phase === 'GAME_OVER') return;
  const record = buildSaveRecord(state, 'Auto-Save (Latest)', AUTOSAVE_ID);
  saveGameRecord(record);
}

export function deleteSavedGame(saveId: string): SavedGameRecord[] {
  const existing = loadSavedGames();
  const updated = existing.filter((s) => s.saveId !== saveId);
  persistSaves(updated);
  return updated;
}

export function parseImportedSaveFile(jsonText: string): SavedGameRecord | null {
  try {
    const parsed = JSON.parse(jsonText) as Partial<SavedGameRecord> & { hexes?: unknown };
    // Support importing either SavedGameRecord or raw GameState
    if (parsed && parsed.state && Array.isArray(parsed.state.hexes) && Array.isArray(parsed.state.players)) {
      return buildSaveRecord(
        parsed.state,
        parsed.saveName || `Imported Turn ${parsed.state.turnNumber}`
      );
    }
    if (parsed && Array.isArray(parsed.hexes) && Array.isArray((parsed as unknown as GameState).players)) {
      const gs = parsed as unknown as GameState;
      return buildSaveRecord(gs, `Imported Turn ${gs.turnNumber}`);
    }
    return null;
  } catch {
    return null;
  }
}
