import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_AGENT_SKILLS, DEFAULT_PERSONA_AGENT } from '../../../../src/db/characterTypes';
import type { Character, CharacterListItem, PersonaEntry } from '../../../../src/db/characterTypes';
import { createPersonaHost, type PersonaReview } from '../../../../src/agent/hosts/persona/createHost';
import { PERSONA_LOOKUP_TOOLS } from '../../../../src/agent/hosts/persona/schemas';
import { defaultDecisions } from '../../../../src/agent/review/diff';
import { applyPersonaReview, personaChanges } from '../../../../src/agent/review/persona';
import { toAgentToolEvent } from '../../../../src/agent/ui/notices';

const draft: PersonaEntry = { id: 'draft1', name: 'Sam', description: 'Surveyor', avatar: 'old' };
const card = {
  id: 'card1', name: 'Mira', imageData: 'private-image',
  data: { spec: { name: 'Mira', description: 'Navigator' }, characterBook: { entries: [{ content: 'Spaceport' }] } },
} as Character;

function setup(copyPortrait?: boolean) {
  const onReview = vi.fn<(review: PersonaReview) => void>();
  const host = createPersonaHost({
    draft, isNew: copyPortrait != null,
    library: [{ ...draft, avatar: 'secret', title: 'Pilot' }],
    characters: [{ id: card.id, name: card.name } as CharacterListItem],
    getCharacter: async id => id === card.id ? card : undefined,
    source: copyPortrait == null ? undefined : { id: card.id, copyPortrait },
    onReview,
  });
  const call = (name: string, headers: Record<string, string>) => host.execute({ name, headers, body: '' });
  return { call, host, onReview };
}

describe('persona agent', () => {
  it('includes the enabled writing instructions directly and honors the selected length', () => {
    const options = {
      draft, library: [], characters: [], isNew: true, getCharacter: async () => undefined, onReview: vi.fn(),
    };
    const prompt = (host: ReturnType<typeof createPersonaHost>) => host.buildSystemPrompt({ extraChunks: [] });
    const compact = prompt(createPersonaHost({ ...options, skills: DEFAULT_AGENT_SKILLS }));
    expect(compact).toContain('100–150 tokens');
    expect(compact).toContain('budget with no minimum');
    expect(compact).toContain('Keep the supplied facts');
    expect(compact).toContain('Do not invent habits');
    const skill = { id: 'mine', name: 'My style', description: '', content: 'Keep my bullet format.' };
    const preferences = { ...DEFAULT_PERSONA_AGENT, length: 'custom' as const, customTokens: 72, skillId: skill.id };
    const custom = prompt(createPersonaHost({ ...options, preferences, skills: [skill] }));
    expect(custom).toContain('72 tokens');
    expect(custom).not.toContain('Compact mode');
    expect(custom).not.toContain('Do not invent habits');
    expect(custom).toContain(skill.content);
    expect(prompt(createPersonaHost({ ...options, preferences, skills: [{ ...skill, enabled: false }] })))
      .not.toContain(skill.content);
  });

  it('keeps portraits out of context and lookup bodies out of history', async () => {
    const { call, host } = setup();
    expect(host.buildSystemPrompt({ extraChunks: [] })).not.toContain('"avatar"');
    const found = await call('search_personas', { query: 'pilot' });
    expect(found.message).toContain('Surveyor');
    expect(found.message).not.toContain('secret');
    expect((await call('search_characters', { query: 'mir' })).message).toContain('card1');
    const read = await call('read_character', { id: card.id });
    expect(read.message).toContain('Navigator');
    expect(read.message).not.toContain(card.imageData);
    expect(toAgentToolEvent(read, undefined, PERSONA_LOOKUP_TOOLS).message).not.toContain('Navigator');
    expect((await call('read_lorebook', { id: card.id })).message).toContain('Spaceport');
  });

  it.each([true, false])('uses the selected creation mode for portraits (copy = %s)', async copy => {
    const { call, host, onReview } = setup(copy);
    await call('create_persona', { name: 'Jo', description: 'Port worker', ...(!copy && { portrait_character_id: card.id }) });
    await call('update_persona', { title: 'Pilot' });
    expect((await call('read_persona', { id: 'draft' })).message).toContain('Pilot');
    expect(onReview).not.toHaveBeenCalled();
    await host.flush?.();
    expect(onReview).toHaveBeenCalledOnce();
    expect(onReview.mock.calls[0][0].isNew).toBe(true);
    expect(onReview.mock.calls[0][0].proposed).toEqual({
      ...draft, name: 'Jo', description: 'Port worker', title: 'Pilot', avatar: copy ? card.imageData : draft.avatar,
    });
  });

  it('carries on when the character it wants was deleted', async () => {
    const { call, host, onReview } = setup();
    expect((await call('read_character', { id: 'gone' })).ok).toBe(false);
    await call('update_persona', { title: 'Pilot' });
    await host.flush?.();
    expect(onReview.mock.calls[0][0]).toMatchObject({ proposed: { title: 'Pilot' } });
    expect(onReview.mock.calls[0][0].isNew).toBeUndefined();
  });

  it('preserves concurrent edits, supports selective review and never writes another persona', async () => {
    const { call, host, onReview } = setup();
    expect((await call('update_persona', { id: 'other', name: 'Jo' })).ok).toBe(false);
    expect((await call('create_persona', { name: 'Jo', description: 'A' })).ok).toBe(false);
    await call('update_persona', { name: 'Jo', description: 'A', title: 'B' });
    await host.flush?.();
    const latest = { ...draft, description: 'Manual edit' };
    const changes = personaChanges(onReview.mock.calls[0][0], latest);
    const decisions = defaultDecisions(changes);
    expect(decisions.description.approved).toBe(false);
    decisions.title.approved = false;
    decisions.name.edited = 'Jay';
    expect(applyPersonaReview(latest, changes, decisions)).toEqual({ ...latest, name: 'Jay' });
    expect(draft.name).toBe('Sam');
  });
});
