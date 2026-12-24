import type { AgentSkill, CharacterBook } from '../../../db/characterTypes';
import { formatCustomContextChunk } from '../../../services/CustomContextService';
import type { ActionResult, AgentHost, AgentToolSpec, ParsedAction } from '../../core/types';
import type { LorebookReviewPayload } from '../../review/types';
import { suggestNames } from '../names/suggestNames';
import { suggestPlaces } from '../names/suggestPlaces';
import { collectBookTargets, MAX_REPLACE_ACROSS_PER_RUN } from '../search';
import { READ_SKILL_TOOL, READ_SKILL_TOOL_SPEC, readSkill, usableSkills } from '../skills';
import type { VaultEdits } from '../vault/edits';
import { VAULT_TOOL_NAMES, VAULT_TOOL_SPECS } from '../vault/schemas';
import { vaultSource, type VaultSource } from '../vault/source';
import { createVaultTools } from '../vault/tools';
import { formatEntryCatalog } from './catalog';
import { buildLorebookAgentSystemPrompt } from './prompt';
import { LOREBOOK_TOOL_SPECS } from './schemas';
import {
  addEntry,
  auditBook,
  deleteEntry,
  entryDisplayName,
  findEntryById,
  findEntryByName,
  formatEntryRead,
  listEntries,
  LOREBOOK_TOOL_NAMES,
  MAX_DELETES_PER_RUN,
  MAX_NEW_ENTRIES_PER_RUN,
  MAX_UPDATES_PER_RUN,
  parseEntryId,
  readEntry,
  readRecursion,
  replaceAcrossBook,
  replaceInEntry,
  searchBook,
  testKeys,
  updateBookSettings,
  updateEntry,
} from './tools';

export interface LorebookAgentHost extends AgentHost {
  peekBook(): CharacterBook;
  applyBook(book: CharacterBook): void;
}

export interface LorebookHostIO {
  /** The open item's vault id. */
  id?: string;
  vault?: VaultSource;
  /** Collects the run's changes to other items. */
  vaultEdits?: VaultEdits;
  getBook: () => CharacterBook;
  setBook: (book: CharacterBook) => Promise<void>;
  getCustomContext: () => Promise<string | null>;
  skills?: readonly AgentSkill[];
  takeSnapshot?: () => Promise<void>;
  maxNewEntries?: number;
  /** When true, flush() stages edits for review instead of persisting them. */
  shouldReview?: () => boolean;
  onPendingReview?: (pending: LorebookReviewPayload) => void;
}

/** Native tools the lorebook agent sends, given its usable skills. */
export function lorebookAgentToolSpecs(skills: readonly AgentSkill[]): readonly AgentToolSpec[] {
  return [...LOREBOOK_TOOL_SPECS, ...VAULT_TOOL_SPECS, ...(skills.length > 0 ? [READ_SKILL_TOOL_SPEC] : [])];
}

export function createLorebookHost(io: LorebookHostIO): LorebookAgentHost {
  const maxNewEntries = io.maxNewEntries ?? MAX_NEW_ENTRIES_PER_RUN;
  const originalBook = structuredClone(io.getBook());
  const originalIds = new Set((originalBook.entries ?? []).map((entry) => entry.id));
  let book = structuredClone(originalBook);
  let dirty = false;
  let addedThisRun = 0;
  let updatedThisRun = 0;
  let deletedThisRun = 0;
  let replaceAcrossThisRun = 0;
  const revisableIds = new Set<number>();
  const entryReadCache = new Map<number, string>();
  let snapshotTaken = false;
  let cachedCustomChunk: string | null | undefined;
  const skills = usableSkills(io.skills);

  const cacheEntryRead = (id: number, formatted: string): void => {
    entryReadCache.set(id, formatted);
  };

  const cacheBookEntry = (id: number): void => {
    const entry = findEntryById(book.entries ?? [], id);
    if (entry) cacheEntryRead(id, formatEntryRead(entry));
  };

  const vaultTools = createVaultTools(io.vault ?? vaultSource, () =>
    io.id == null
      ? undefined
      : { type: 'lorebook', id: io.id, name: book.name ?? '', description: book.description ?? '', book }, io.vaultEdits);

  return {
    toolNames: [...LOREBOOK_TOOL_NAMES, ...VAULT_TOOL_NAMES, ...(skills.length > 0 ? [READ_SKILL_TOOL] : [])],
    tools: lorebookAgentToolSpecs(skills),

    buildSystemPrompt(input: { extraChunks: string[] }): string {
      return buildLorebookAgentSystemPrompt(input.extraChunks, skills);
    },

    async extraContextChunks(): Promise<string[]> {
      if (cachedCustomChunk === undefined) {
        const custom = await io.getCustomContext();
        cachedCustomChunk = custom ? formatCustomContextChunk(custom) : null;
      }
      const chunks: string[] = [];
      if (cachedCustomChunk) chunks.push(cachedCustomChunk);
      chunks.push(formatEntryCatalog(book));
      return chunks;
    },

    async execute(action: ParsedAction): Promise<ActionResult> {
      const fromVault = vaultTools(action);
      if (fromVault) return fromVault;
      if (action.name === 'list_entries') {
        return listEntries(book);
      }
      if (action.name === 'read_entry') {
        const parsedId = parseEntryId(action.headers.id);
        if (parsedId != null) {
          const cached = entryReadCache.get(parsedId);
          if (cached != null) {
            return { ok: true, toolName: 'read_entry', message: cached };
          }
        }
        const result = readEntry(book, action);
        if (result.ok && parsedId != null) cacheEntryRead(parsedId, result.message);
        return result;
      }
      if (action.name === 'add_entry') {
        const existing = findEntryByName(book.entries ?? [], entryDisplayName(action));
        const revisable = existing != null && revisableIds.has(existing.id);
        if (!revisable && addedThisRun >= maxNewEntries) {
          return {
            ok: false,
            toolName: 'add_entry',
            message: `limit: max ${maxNewEntries} new entries per run`,
          };
        }
        const applied = addEntry(book, action, revisableIds, originalIds);
        if (!applied.result.ok) return applied.result;
        if (applied.entryId != null) revisableIds.add(applied.entryId);
        if (applied.created) addedThisRun += 1;
        if (applied.changed) {
          book = applied.book;
          dirty = true;
          if (applied.entryId != null) cacheBookEntry(applied.entryId);
        }
        return applied.result;
      }
      if (action.name === 'update_entry') {
        if (updatedThisRun >= MAX_UPDATES_PER_RUN) {
          return {
            ok: false,
            toolName: 'update_entry',
            message: `limit: max ${MAX_UPDATES_PER_RUN} updates per run`,
          };
        }
        const applied = updateEntry(book, action);
        if (!applied.result.ok) return applied.result;
        if (applied.changed) {
          book = applied.book;
          dirty = true;
          updatedThisRun += 1;
        }
        if (applied.entry) cacheEntryRead(applied.entry.id, formatEntryRead(applied.entry));
        return applied.result;
      }
      if (action.name === 'replace_in_entry') {
        if (updatedThisRun >= MAX_UPDATES_PER_RUN) {
          return {
            ok: false,
            toolName: 'replace_in_entry',
            message: `limit: max ${MAX_UPDATES_PER_RUN} updates per run`,
          };
        }
        const applied = replaceInEntry(book, action);
        if (!applied.result.ok) return applied.result;
        if (applied.changed) {
          book = applied.book;
          dirty = true;
          updatedThisRun += 1;
        }
        if (applied.entry) cacheEntryRead(applied.entry.id, formatEntryRead(applied.entry));
        return applied.result;
      }
      if (action.name === 'search') {
        return searchBook(book, action);
      }
      if (action.name === 'audit_book') {
        return auditBook(book);
      }
      if (action.name === 'suggest_names') {
        return suggestNames(action, collectBookTargets(book).map((target) => target.text));
      }
      if (action.name === 'suggest_places') {
        return suggestPlaces(action, collectBookTargets(book).map((target) => target.text));
      }
      if (action.name === READ_SKILL_TOOL && skills.length > 0) {
        return readSkill(skills, action);
      }
      if (action.name === 'read_recursion') {
        return readRecursion(book, action);
      }
      if (action.name === 'test_keys') {
        return testKeys(book, action);
      }
      if (action.name === 'replace_across') {
        if (replaceAcrossThisRun >= MAX_REPLACE_ACROSS_PER_RUN) {
          return {
            ok: false,
            toolName: 'replace_across',
            message: `limit: max ${MAX_REPLACE_ACROSS_PER_RUN} replace_across calls per run`,
          };
        }
        const applied = replaceAcrossBook(book, action);
        if (!applied.result.ok) return applied.result;
        if (applied.changed) {
          book = applied.book;
          dirty = true;
          replaceAcrossThisRun += 1;
          entryReadCache.clear();
        }
        return applied.result;
      }
      if (action.name === 'update_book_settings') {
        if (updatedThisRun >= MAX_UPDATES_PER_RUN) {
          return {
            ok: false,
            toolName: 'update_book_settings',
            message: `limit: max ${MAX_UPDATES_PER_RUN} updates per run`,
          };
        }
        const applied = updateBookSettings(book, action);
        if (!applied.result.ok) return applied.result;
        if (applied.changed) {
          book = applied.book;
          dirty = true;
          updatedThisRun += 1;
        }
        return applied.result;
      }
      if (action.name === 'delete_entry') {
        if (deletedThisRun >= MAX_DELETES_PER_RUN) {
          return {
            ok: false,
            toolName: 'delete_entry',
            message: `limit: max ${MAX_DELETES_PER_RUN} deletes per run`,
          };
        }
        const applied = deleteEntry(book, action);
        if (!applied.result.ok) return applied.result;
        book = applied.book;
        dirty = true;
        deletedThisRun += 1;
        if (applied.entryId != null) {
          entryReadCache.delete(applied.entryId);
          revisableIds.delete(applied.entryId);
        }
        return applied.result;
      }
      return {
        ok: false,
        toolName: action.name,
        message: `unknown_action: ${action.name}`,
      };
    },

    peekBook(): CharacterBook {
      return book;
    },

    applyBook(next: CharacterBook): void {
      book = next;
      dirty = true;
      entryReadCache.clear();
    },

    async flush(): Promise<void> {
      if (!dirty) return;
      if (io.shouldReview?.()) {
        io.onPendingReview?.({
          originalBook: structuredClone(originalBook),
          proposedBook: structuredClone(book),
        });
        dirty = false;
        return;
      }
      if (!snapshotTaken) {
        await io.takeSnapshot?.();
        snapshotTaken = true;
      }
      await io.setBook(book);
      dirty = false;
    },
  };
}
