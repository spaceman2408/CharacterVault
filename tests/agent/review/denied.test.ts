import { describe, expect, it } from 'vitest';
import { isDeniedEdit } from '../../../src/agent/review/denied';
import type { ReviewGroup } from '../../../src/agent/review/AgentReviewModal';
import type { AgentReviewChange } from '../../../src/agent/review/types';
import type { AgentToolEvent } from '../../../src/agent/ui/types';

const field = (fieldId: 'personality' | 'scenario'): AgentReviewChange => ({ id: `field:${fieldId}`, kind: 'field', fieldId, label: fieldId, before: '', after: 'x' });
const added = (entryId: number): AgentReviewChange => ({ id: `entry-added:${entryId}`, kind: 'entry-added', entryId, title: `E${entryId}`, keys: [], content: '' });
const edit = (toolName: string, target?: AgentToolEvent['target'], headers: Record<string, string> = {}): AgentToolEvent => ({
  toolName, ok: true, message: 'ok', target, call: { headers, body: '' },
});
const personality = edit('update_field', { type: 'field', id: 'personality' });
const scenario = edit('update_field', { type: 'field', id: 'scenario' });
const own = (...changes: AgentReviewChange[]): ReviewGroup => ({ key: 'own', type: 'character', changes });
const approve = (key: string, ...ids: string[]) => ({ [key]: Object.fromEntries(ids.map((id) => [id, { approved: true }])) });

describe('isDeniedEdit', () => {
  it('marks only the edits that were turned down', () => {
    const group = own(field('personality'), field('scenario'), added(4));
    const decisions = approve('own', 'field:scenario');
    expect(isDeniedEdit(personality, group, decisions)).toBe(true);
    expect(isDeniedEdit(scenario, group, decisions)).toBe(false);
    expect(isDeniedEdit(edit('add_entry', { type: 'entry', id: 4 }), group, decisions)).toBe(true);
  });

  it('marks every edit when the run is discarded, but not lookups or new items', () => {
    const group = own(field('personality'));
    expect(isDeniedEdit(personality, group, null)).toBe(true);
    expect(isDeniedEdit(edit('replace_across'), group, null)).toBe(true);
    expect(isDeniedEdit(edit('read_field', { type: 'field', id: 'personality' }), group, null)).toBe(false);
    expect(isDeniedEdit(edit('create_item', { type: 'item', itemType: 'character', id: 'own' }), group, null)).toBe(false);
  });

  it('leaves an edit it cannot place alone while something was approved', () => {
    expect(isDeniedEdit(edit('replace_across'), own(field('personality'), field('scenario')), approve('own', 'field:scenario'))).toBe(false);
  });

  it('keeps the open item and other items apart', () => {
    const other: ReviewGroup = { key: 'b1', type: 'lorebook', name: 'Book', changes: [added(1), added(2)] };
    const inBook = (name: string) => edit('update_item', { type: 'item', itemType: 'lorebook', id: 'b1' }, { part: 'new entry', name });
    const decisions = approve('b1', 'entry-added:2');
    expect(isDeniedEdit(inBook('E1'), other, decisions)).toBe(true);
    expect(isDeniedEdit(inBook('E2'), other, decisions)).toBe(false);
    expect(isDeniedEdit(personality, other, null)).toBe(false);
  });
});
