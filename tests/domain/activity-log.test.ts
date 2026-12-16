import { describe, it, expect } from 'vitest';
import { CharacterState } from '../../src/domain/types';
import { createBlankCharacter } from '../../src/domain/roster';
import { createBackupPayload, validateBackupPayload } from '../../src/domain/backup';
import { applyDamage, applyHealing, setTempHp } from '../../src/domain/health';
import { createResource } from '../../src/domain/resources';
import {
  MAX_ACTIVITY_ENTRIES,
  appendActivity,
  castSpellWithLog,
  clearActivityLog,
  groupActivityByDay,
  longRestWithLog,
  sanitizeActivityLog,
  spendResourceWithLog,
  updateHealthWithLog,
  updateResourceUsesWithLog,
  updateSpellSlotValuesWithLog,
} from '../../src/domain/activity-log';

const trait = createResource(
  { name: 'Furia', category: 'feat_trait', usageMode: 'limited', maxUses: 1, description: '' },
  0
);
const spell = createResource(
  { name: 'Bendecir', category: 'spell', usageMode: 'limited', spellLevel: 1, maxUses: null, description: '' },
  1
);

function character(): CharacterState {
  return {
    ...createBlankCharacter(),
    health: { maxHp: 20, currentHp: 10, tempHp: 3 },
    resources: [trait, spell],
  };
}

describe('activity log', () => {
  it('logs the full damage dealt and the resulting health, including temporary HP', () => {
    const state = character();
    const next = updateHealthWithLog(state, applyDamage(state.health, 50), { type: 'damage', amount: 50 });
    expect(next.health).toEqual({ maxHp: 20, currentHp: 0, tempHp: 0 });
    expect(next.activityLog?.[0]).toMatchObject({
      kind: 'damage',
      title: '50 de daño',
      detail: 'PG 10 → 0/20 · Temporales 3 → 0',
    });
  });

  it('logs healing and skips unchanged temporary HP edits', () => {
    const state = character();
    const healed = updateHealthWithLog(state, applyHealing(state.health, 5), { type: 'heal', amount: 5 });
    expect(healed.activityLog?.[0]).toMatchObject({ kind: 'heal', title: '5 de curación', detail: 'PG 10 → 15/20' });

    const same = updateHealthWithLog(state, setTempHp(state.health, 3), { type: 'temp' });
    expect(same.activityLog ?? []).toHaveLength(0);
  });

  it('spends and logs a trait, and does nothing once it is exhausted', () => {
    const used = spendResourceWithLog(character(), trait.id);
    expect(used.resources[0].availableUses).toBe(0);
    expect(used.activityLog?.[0]).toMatchObject({ kind: 'trait', title: 'Furia', detail: 'Quedan 0/1 usos' });
    expect(spendResourceWithLog(used, trait.id)).toBe(used);
  });

  it('logs which spell was cast, and does nothing without slots', () => {
    const cast = castSpellWithLog(character(), 1, spell.id);
    expect(cast.spellSlots[1].available).toBe(2);
    expect(cast.activityLog?.[0]).toMatchObject({
      kind: 'spell',
      title: 'Bendecir',
      detail: 'Nivel 1 · Quedan 2/3 espacios',
    });
    const state = character();
    expect(castSpellWithLog(state, 2, spell.id)).toBe(state);
  });

  it('logs manual adjustments only when the counters change', () => {
    const state = character();
    expect(updateResourceUsesWithLog(state, trait.id, 1, 1)).toBe(state);
    expect(updateResourceUsesWithLog(state, trait.id, 2, 4).activityLog?.[0].detail).toBe('Usos 1/1 → 2/4');
    expect(updateSpellSlotValuesWithLog(state, 1, 3, 3)).toBe(state);
    expect(updateSpellSlotValuesWithLog(state, 1, 1, 4).activityLog?.[0].detail).toBe('3/3 → 1/4');
  });

  it('keeps the log across a long rest, newest first', () => {
    const rested = longRestWithLog(spendResourceWithLog(character(), trait.id));
    expect(rested.health.currentHp).toBe(20);
    expect(rested.activityLog?.map((e) => e.kind)).toEqual(['rest', 'trait']);
    expect(clearActivityLog(rested).activityLog).toEqual([]);
  });

  it('drops the oldest entries over the limit', () => {
    let state = character();
    for (let i = 0; i <= MAX_ACTIVITY_ENTRIES; i++) {
      state = appendActivity(state, { kind: 'trait', title: `${i}`, detail: '' });
    }
    expect(state.activityLog).toHaveLength(MAX_ACTIVITY_ENTRIES);
    expect(state.activityLog?.[0].title).toBe(`${MAX_ACTIVITY_ENTRIES}`);
    expect(state.activityLog?.[MAX_ACTIVITY_ENTRIES - 1].title).toBe('1');
  });

  it('groups entries by local day', () => {
    let state = character();
    for (const date of [new Date(2026, 0, 1, 10), new Date(2026, 0, 2, 9), new Date(2026, 0, 2, 11)]) {
      state = appendActivity(state, { kind: 'heal', title: 'x', detail: '' }, date);
    }
    expect(groupActivityByDay(state.activityLog ?? []).map((d) => d.entries.length)).toEqual([2, 1]);
  });

  it('discards malformed entries', () => {
    const good = { id: 'a', timestamp: '2026-01-01T10:00:00.000Z', kind: 'heal', title: 'x', detail: 'y' };
    expect(sanitizeActivityLog(undefined)).toEqual([]);
    expect(
      sanitizeActivityLog([null, { ...good, kind: 'otro' }, { ...good, timestamp: 'ayer' }, good])
    ).toEqual([good]);
  });

  it('survives a backup round trip and accepts backups without a log', () => {
    const state = castSpellWithLog(character(), 1, spell.id);
    const payload = JSON.parse(JSON.stringify(createBackupPayload(state)));
    const restored = validateBackupPayload(payload);
    expect(restored.isValid && restored.payload.activityLog).toEqual(state.activityLog);

    delete payload.activityLog;
    const legacy = validateBackupPayload(payload);
    expect(legacy.isValid && legacy.payload.activityLog).toEqual([]);
  });
});
