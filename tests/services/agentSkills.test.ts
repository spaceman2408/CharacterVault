import { describe, expect, it } from 'vitest';
import { DEFAULT_AGENT_SKILLS } from '../../src/db/characterTypes';
import {
  activeAgentSkills,
  cloneDefaultAgentSkills,
  isDefaultAgentSkills,
  isEditedDefaultSkill,
  normalizeAgentSkills,
  resolveAgentSkills,
  storableAgentSkills,
  validateAgentSkills,
} from '../../src/services/agentSkills';
import {
  applyBackupToDraft,
  buildSettingsBackup,
  parseSettingsBackup,
} from '../../src/services/SettingsBackupService';
import { createDefaultDraft } from '../../src/components/settings/hooks/useSettingsDraft';

describe('agent skills settings', () => {
  it('uses the defaults until the list is stored', () => {
    expect(resolveAgentSkills(undefined)).toEqual(DEFAULT_AGENT_SKILLS);
    expect(resolveAgentSkills([])).toEqual([]);
  });

  it('recognizes an unedited default list', () => {
    const skills = cloneDefaultAgentSkills();
    expect(isDefaultAgentSkills(skills)).toBe(true);
    skills[0] = { ...skills[0], content: `${skills[0].content}\nMore.` };
    expect(isDefaultAgentSkills(skills)).toBe(false);
    expect(isDefaultAgentSkills(cloneDefaultAgentSkills().slice(1))).toBe(false);
  });

  it('every default skill is usable and uniquely named', () => {
    expect(validateAgentSkills(DEFAULT_AGENT_SKILLS)).toBeNull();
    for (const skill of DEFAULT_AGENT_SKILLS) {
      expect(skill.name.trim()).not.toBe('');
      expect(skill.description.trim()).not.toBe('');
      expect(skill.content.trim()).not.toBe('');
    }
  });

  it('rejects duplicate names and nameless skills with content', () => {
    const base = { description: '', content: 'x' };
    expect(
      validateAgentSkills([
        { id: '1', name: 'Tone', ...base },
        { id: '2', name: ' tone ', ...base },
      ]),
    ).toContain('two skills are named');
    expect(validateAgentSkills([{ id: '1', name: '', ...base }])).toContain('needs a name');
    expect(validateAgentSkills([{ id: '1', name: '', description: '', content: '' }])).toBeNull();
  });

  it('normalizes stored values', () => {
    expect(normalizeAgentSkills('nope')).toBeUndefined();
    const [skill] = normalizeAgentSkills([{ name: 'A', content: 5 }, null]) ?? [];
    expect(skill.name).toBe('A');
    expect(skill.content).toBe('');
    expect(skill.id).toMatch(/^skill-/);
  });
});

describe('agent skills in settings backups', () => {
  const saved = {
    id: 'app-settings' as const,
    ui: { theme: 'system' as const, editorFontSize: 16, sidebarWidth: 280 },
    version: 1,
  };

  it('exports the defaults when none are stored', () => {
    const file = buildSettingsBackup(saved, false);
    expect(file.settings.agentSkills).toEqual(DEFAULT_AGENT_SKILLS);
  });

  it('round-trips custom skills into the draft', () => {
    const custom = [{ id: 'x', name: 'Mine', description: 'Use always.', content: 'Do it.' }];
    const file = parseSettingsBackup(
      JSON.parse(JSON.stringify(buildSettingsBackup({ ...saved, agentSkills: custom }, false))),
    );
    expect(applyBackupToDraft(createDefaultDraft(), file).agentSkills).toEqual(custom);
  });

  it('adds Persona Writing to older customized lists once and respects later removal', () => {
    const custom = [{ id: 'mine', name: 'My skill', description: '', content: 'Keep me.' }];
    const file = buildSettingsBackup({ ...saved, agentSkills: custom }, false);
    expect(parseSettingsBackup(file).settings.agentSkills).toEqual(custom);
    delete file.settings.ui.personaAgent;
    const restored = parseSettingsBackup(file);
    expect(restored.settings.agentSkills?.map(skill => skill.name)).toEqual(['My skill', 'Persona Writing']);
    expect(parseSettingsBackup(restored).settings.agentSkills).toEqual(restored.settings.agentSkills);
  });

  it('keeps the current skills when a backup predates skills', () => {
    const file = buildSettingsBackup(saved, false);
    delete file.settings.agentSkills;
    const draft = { ...createDefaultDraft(), agentSkills: [{ id: 'y', name: 'Keep', description: '', content: 'k' }] };
    expect(applyBackupToDraft(draft, parseSettingsBackup(file)).agentSkills).toEqual(draft.agentSkills);
  });
});

describe('agent skill on/off and defaults', () => {
  it('stores a turned-off default list, since it is no longer the defaults', () => {
    const skills = cloneDefaultAgentSkills();
    skills[2] = { ...skills[2], enabled: false };
    expect(isDefaultAgentSkills(skills)).toBe(false);
  });

  it('keeps only enabled: false when normalizing', () => {
    const [off, on, junk] =
      normalizeAgentSkills([
        { id: 'a', name: 'A', content: 'x', enabled: false },
        { id: 'b', name: 'B', content: 'x', enabled: true },
        { id: 'c', name: 'C', content: 'x', enabled: 'no' },
      ]) ?? [];
    expect(off.enabled).toBe(false);
    expect('enabled' in on).toBe(false);
    expect('enabled' in junk).toBe(false);
  });

  it('flags a default only when its text differs from the shipped one', () => {
    const [builtin] = cloneDefaultAgentSkills();
    expect(isEditedDefaultSkill(builtin)).toBe(false);
    expect(isEditedDefaultSkill({ ...builtin, enabled: false })).toBe(false);
    expect(isEditedDefaultSkill({ ...builtin, content: 'Mine.' })).toBe(true);
    expect(isEditedDefaultSkill({ id: 'skill-x', name: 'X', description: '', content: 'x' })).toBe(false);
  });
});

describe('activeAgentSkills', () => {
  const mine = [{ id: 'm', name: 'Mine', description: '', content: 'x' }];
  const ui = { theme: 'system' as const, editorFontSize: 16, sidebarWidth: 280 };

  it('gives the stored skills, or the defaults when none are stored', () => {
    expect(activeAgentSkills({ ui, agentSkills: mine })).toBe(mine);
    expect(activeAgentSkills({ ui })).toBe(DEFAULT_AGENT_SKILLS);
    expect(activeAgentSkills(undefined)).toBe(DEFAULT_AGENT_SKILLS);
  });

  it('gives no skills while skills are switched off, the same array each time', () => {
    const off = { ui: { ...ui, agentSkillsEnabled: false }, agentSkills: mine };
    expect(activeAgentSkills(off)).toEqual([]);
    expect(activeAgentSkills(off)).toBe(activeAgentSkills({ ui: { ...ui, agentSkillsEnabled: false } }));
  });

  it('round-trips the switch through a settings backup', () => {
    const saved = { id: 'app-settings' as const, ui: { ...ui, agentSkillsEnabled: false }, version: 1 };
    const file = parseSettingsBackup(JSON.parse(JSON.stringify(buildSettingsBackup(saved, false))));
    expect(file.settings.ui.agentSkillsEnabled).toBe(false);
    expect(applyBackupToDraft(createDefaultDraft(), file).agentSkillsEnabled).toBe(false);
    const legacy = parseSettingsBackup({ ...file, settings: { ...file.settings, ui: { theme: 'system' } } });
    expect(applyBackupToDraft(createDefaultDraft(), legacy).agentSkillsEnabled).toBe(true);
  });
});

describe('storableAgentSkills', () => {
  it('stores nothing for the defaults and drops skills left completely blank', () => {
    expect(storableAgentSkills(cloneDefaultAgentSkills())).toBeUndefined();
    const blank = { id: 'b', name: ' ', description: '', content: '' };
    const named = { id: 'n', name: 'Tone', description: '', content: '' };
    expect(storableAgentSkills([blank, ...cloneDefaultAgentSkills()])).toEqual(DEFAULT_AGENT_SKILLS);
    expect(storableAgentSkills([blank, named])).toEqual([named]);
    expect(storableAgentSkills([blank])).toEqual([]);
  });
});
