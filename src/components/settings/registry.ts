/**
 * @fileoverview Settings tab registry — add new tabs here.
 * @module components/settings/registry
 */

import { Bot, Brain, Download, LayoutGrid, MessageSquare, Palette, Wand2 } from 'lucide-react';
import { AIConfigTab } from './tabs/AIConfigTab';
import { AgentTab } from './tabs/AgentTab';
import { BackupTab } from './tabs/BackupTab';
import { EditorTab } from './tabs/EditorTab';
import { PromptsTab } from './tabs/PromptsTab';
import { SectionsTab } from './tabs/SectionsTab';
import { CreationStudioTab } from './tabs/CreationStudioTab';
import { builtinPresetForUrl } from './config/aiBaseUrlPresets';
import { isOpenRouterBaseUrl } from '../../services/providers';
import type { SettingsGroupLink, SettingsTabModule } from './types';

const ACCOUNT_PRESET_IDS = new Set(['nano-gpt', 'synthetic', 'openrouter']);

/**
 * Ordered list of settings tabs.
 * To add a new tab: create `tabs/FooTab.tsx`, then append an entry here.
 */
export const SETTINGS_TABS: SettingsTabModule[] = [
  {
    id: 'ai',
    label: 'AI',
    icon: Brain,
    groups: (draft) => {
      const presetId = builtinPresetForUrl(draft.ai.baseUrl)?.id;
      const links: Array<SettingsGroupLink | false> = [
        { id: 'ai-endpoint', label: 'Endpoint' },
        isOpenRouterBaseUrl(draft.ai.baseUrl) && { id: 'ai-openrouter', label: 'OpenRouter' },
        presetId === 'nano-gpt' && { id: 'ai-nanogpt', label: 'NanoGPT' },
        !!presetId && ACCOUNT_PRESET_IDS.has(presetId) && { id: 'ai-account', label: 'Account' },
        { id: 'ai-generation', label: 'Generation' },
        { id: 'ai-sampler', label: 'Sampler' },
        { id: 'ai-clear', label: 'Clear AI settings' },
      ];
      return links.filter((link): link is SettingsGroupLink => !!link);
    },
    Component: AIConfigTab,
  },
  {
    id: 'prompts',
    label: 'Prompts',
    icon: MessageSquare,
    groups: [
      { id: 'prompts-toolbar', label: 'Toolbar buttons' },
      { id: 'prompts-primary', label: 'Primary operations' },
      { id: 'prompts-polish', label: 'Polish operations' },
    ],
    Component: PromptsTab,
  },
  {
    id: 'agent',
    label: 'Agent',
    icon: Bot,
    groups: [
      { id: 'agent-model', label: 'Model' },
      { id: 'agent-edits', label: 'Edits' },
      { id: 'agent-skills', label: 'Skills' },
    ],
    Component: AgentTab,
  },
  {
    id: 'editor',
    label: 'Editor',
    icon: Palette,
    groups: [
      { id: 'editor-chat', label: 'Chat panel' },
      { id: 'editor-links', label: 'Editor links' },
      { id: 'editor-export', label: 'Export' },
      { id: 'editor-roleplay', label: 'Roleplay colors' },
      { id: 'editor-macros', label: 'Name macros' },
      { id: 'editor-spellcheck', label: 'Spellcheck' },
    ],
    Component: EditorTab,
  },
  { id: 'sections', label: 'Sections', icon: LayoutGrid, Component: SectionsTab },
  {
    id: 'studio',
    label: 'Creation Studio',
    icon: Wand2,
    groups: [
      { id: 'studio-fields', label: 'Generation fields' },
      { id: 'studio-tags', label: 'Tag browser' },
      { id: 'studio-prompts', label: 'Generation prompts' },
      { id: 'studio-vortex', label: 'Lucky vortex' },
    ],
    Component: CreationStudioTab,
  },
  {
    id: 'backup',
    label: 'Backup',
    icon: Download,
    groups: [
      { id: 'backup-export', label: 'Export settings' },
      { id: 'backup-import', label: 'Import settings' },
    ],
    Component: BackupTab,
  },
];
