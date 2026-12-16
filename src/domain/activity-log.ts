import { ActivityKind, ActivityLogEntry, CharacterState, HealthRecord, ResourceItem, SpellSlotsMap } from './types';
import { applyLongRest, spendResource, updateResourceMaxUses, updateResourceUses } from './resources';
import { spendSpellSlot, updateSpellSlotMax, updateSpellSlotValues } from './spells';

/** Entradas conservadas por personaje; las más antiguas se descartan para no llenar localStorage. */
export const MAX_ACTIVITY_ENTRIES = 500;

export const ACTIVITY_KINDS: { id: ActivityKind; label: string; icon: string }[] = [
  { id: 'damage', label: 'Daño', icon: '🩸' },
  { id: 'heal', label: 'Curación', icon: '💚' },
  { id: 'spell', label: 'Conjuros', icon: '✨' },
  { id: 'trait', label: 'Rasgos', icon: '⚡' },
  { id: 'rest', label: 'Descansos', icon: '🌙' },
  { id: 'adjust', label: 'Ajustes', icon: '✏️' },
];

/** Cambio de salud solicitado; `amount` es la cantidad indicada, antes de aplicar topes. */
export type HealthAction =
  | { type: 'damage' | 'heal'; amount: number }
  | { type: 'temp' | 'max' };

type NewEntry = Pick<ActivityLogEntry, 'kind' | 'title' | 'detail'>;

/**
 * Añade una entrada al principio del registro (orden: más reciente primero).
 */
export function appendActivity(state: CharacterState, entry: NewEntry, now: Date = new Date()): CharacterState {
  const id = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `log-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`;
  const log = state.activityLog ?? [];
  return {
    ...state,
    activityLog: [{ id, timestamp: now.toISOString(), ...entry }, ...log].slice(0, MAX_ACTIVITY_ENTRIES),
  };
}

export function clearActivityLog(state: CharacterState): CharacterState {
  return { ...state, activityLog: [] };
}

function describeHealthChange(before: HealthRecord, after: HealthRecord): string {
  const parts = [`PG ${before.currentHp} → ${after.currentHp}/${after.maxHp}`];
  if (before.tempHp !== after.tempHp) {
    parts.push(`Temporales ${before.tempHp} → ${after.tempHp}`);
  }
  return parts.join(' · ');
}

/**
 * Aplica la nueva salud y registra el daño, la curación o el ajuste que la ha producido.
 */
export function updateHealthWithLog(state: CharacterState, health: HealthRecord, action: HealthAction): CharacterState {
  const before = state.health;
  const next = { ...state, health };

  switch (action.type) {
    case 'damage':
      return appendActivity(next, {
        kind: 'damage',
        title: `${action.amount} de daño`,
        detail: describeHealthChange(before, health),
      });
    case 'heal':
      return appendActivity(next, {
        kind: 'heal',
        title: `${action.amount} de curación`,
        detail: describeHealthChange(before, health),
      });
    case 'temp':
      if (before.tempHp === health.tempHp) return next;
      return appendActivity(next, {
        kind: 'adjust',
        title: 'PG temporales',
        detail: `${before.tempHp} → ${health.tempHp}`,
      });
    case 'max':
      if (before.maxHp === health.maxHp) return next;
      return appendActivity(next, {
        kind: 'adjust',
        title: 'PG máximos',
        detail: `${before.maxHp} → ${health.maxHp}`,
      });
  }
}

/**
 * Gasta un uso de un rasgo limitado y lo registra. Sin usos disponibles no cambia nada.
 */
export function spendResourceWithLog(state: CharacterState, id: string): CharacterState {
  const before = state.resources.find((r) => r.id === id);
  if (!before) return state;
  const after = spendResource(before);
  if (after.availableUses === before.availableUses) return state;

  return appendActivity(
    { ...state, resources: state.resources.map((r) => (r.id === id ? after : r)) },
    { kind: 'trait', title: before.name, detail: `Quedan ${after.availableUses}/${after.maxUses} usos` }
  );
}

/**
 * Gasta un espacio del nivel indicado y registra el conjuro lanzado. Sin espacios no cambia nada.
 */
export function castSpellWithLog(state: CharacterState, level: number, resourceId?: string): CharacterState {
  const spellSlots = spendSpellSlot(state.spellSlots, level);
  if (spellSlots === state.spellSlots) return state;

  const spell = state.resources.find((r) => r.id === resourceId);
  const { available, max } = spellSlots[level];
  return appendActivity(
    { ...state, spellSlots },
    {
      kind: 'spell',
      title: spell?.name ?? `Conjuro de nivel ${level}`,
      detail: `Nivel ${level} · Quedan ${available}/${max} espacios`,
    }
  );
}

function withResourceAdjustment(state: CharacterState, id: string, resources: ResourceItem[]): CharacterState {
  const before = state.resources.find((r) => r.id === id);
  const after = resources.find((r) => r.id === id);
  if (!before || !after) return state;
  if (before.availableUses === after.availableUses && before.maxUses === after.maxUses) return state;

  return appendActivity(
    { ...state, resources },
    {
      kind: 'adjust',
      title: before.name,
      detail: `Usos ${before.availableUses ?? 0}/${before.maxUses ?? 0} → ${after.availableUses}/${after.maxUses}`,
    }
  );
}

export function updateResourceUsesWithLog(state: CharacterState, id: string, available: number, max: number): CharacterState {
  return withResourceAdjustment(state, id, updateResourceUses(state.resources, id, available, max));
}

export function updateResourceMaxUsesWithLog(state: CharacterState, id: string, max: number): CharacterState {
  return withResourceAdjustment(state, id, updateResourceMaxUses(state.resources, id, max));
}

function withSlotAdjustment(state: CharacterState, level: number, spellSlots: SpellSlotsMap): CharacterState {
  const before = state.spellSlots[level];
  const after = spellSlots[level];
  if (!before || (before.available === after.available && before.max === after.max)) return state;

  return appendActivity(
    { ...state, spellSlots },
    {
      kind: 'adjust',
      title: `Espacios de nivel ${level}`,
      detail: `${before.available}/${before.max} → ${after.available}/${after.max}`,
    }
  );
}

export function updateSpellSlotValuesWithLog(state: CharacterState, level: number, available: number, max: number): CharacterState {
  return withSlotAdjustment(state, level, updateSpellSlotValues(state.spellSlots, level, available, max));
}

export function updateSpellSlotMaxWithLog(state: CharacterState, level: number, max: number): CharacterState {
  return withSlotAdjustment(state, level, updateSpellSlotMax(state.spellSlots, level, max));
}

export function longRestWithLog(state: CharacterState): CharacterState {
  const next = applyLongRest(state);
  return appendActivity(next, {
    kind: 'rest',
    title: 'Descanso largo',
    detail: describeHealthChange(state.health, next.health),
  });
}

/**
 * Descarta entradas mal formadas de un registro leído de localStorage o de un respaldo.
 */
export function sanitizeActivityLog(value: unknown): ActivityLogEntry[] {
  if (!Array.isArray(value)) return [];
  const entries: ActivityLogEntry[] = [];
  for (const raw of value as unknown[]) {
    if (typeof raw !== 'object' || raw === null) continue;
    const { id, timestamp, kind, title, detail } = raw as Partial<Record<keyof ActivityLogEntry, unknown>>;
    const knownKind = ACTIVITY_KINDS.find((k) => k.id === kind);
    if (typeof id !== 'string' || typeof title !== 'string' || !knownKind) continue;
    if (typeof timestamp !== 'string' || Number.isNaN(Date.parse(timestamp))) continue;
    entries.push({ id, timestamp, kind: knownKind.id, title, detail: typeof detail === 'string' ? detail : '' });
    if (entries.length === MAX_ACTIVITY_ENTRIES) break;
  }
  return entries;
}

export interface ActivityDay {
  /** Fecha local legible, p. ej. "miércoles, 16 de diciembre de 2026". */
  label: string;
  entries: ActivityLogEntry[];
}

/**
 * Agrupa las entradas por día local conservando su orden.
 */
export function groupActivityByDay(entries: ActivityLogEntry[]): ActivityDay[] {
  const days: ActivityDay[] = [];
  for (const entry of entries) {
    const label = new Date(entry.timestamp).toLocaleDateString('es-ES', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    const last = days[days.length - 1];
    if (last?.label === label) {
      last.entries.push(entry);
    } else {
      days.push({ label, entries: [entry] });
    }
  }
  return days;
}
