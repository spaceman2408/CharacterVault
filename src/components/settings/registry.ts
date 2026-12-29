/**
 * @fileoverview Settings tab registry — add new tabs here.
 * @module components/settings/registry
 */

import { Bot, Brain, Download, LayoutGrid, MessageCircleMore, MessageSquare, Palette, SquarePen, Wand2 } from 'lucide-react';
import { AIConfigTab } from './tabs/AIConfigTab';
import { AgentTab } from './tabs/AgentTab';
import { AppearanceTab } from './tabs/AppearanceTab';
import { BackupTab } from './tabs/BackupTab';
import { ChatTab } from './tabs/ChatTab';
import { EditorTab } from './tabs/EditorTab';
import { PromptsTab } from './tabs/PromptsTab';
import { SectionsTab } from './tabs/SectionsTab';
import { CreationStudioTab } from './tabs/CreationStudioTab';
import { aiConfigLabel, builtinPresetForUrl } from './config/aiBaseUrlPresets';
import { isOpenRouterBaseUrl } from '../../services/providers';
import type { SettingsGroupLink, SettingsTabModule } from './types';
import { AGENT_NAME } from '../../utils/agentName';

const ACCOUNT_PRESET_IDS = new Set(['nano-gpt', 'synthetic', 'openrouter']);

const onOff = (on: boolean) => (on ? 'on' : 'off');

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const joinOr = (parts: Array<string | false>, fallback: string) =>
  parts.filter(Boolean).join(' · ') || fallback;

/**
 * Ordered list of settings tabs.
 * To add a new tab: create `tabs/FooTab.tsx`, then append an entry here.
 */
export const SETTINGS_TABS: SettingsTabModule[] = [
  {
    id: 'ai',
    label: 'AI',
    icon: Brain,
    summary: ({ ai }) => aiConfigLabel(ai),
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
    summary: (draft) => {
      const custom = draft.toolbar.customOps.length;
      const routed = Object.keys(draft.promptModels).length;
      return joinOr(
        [custom > 0 && plural(custom, 'custom button'), routed > 0 && `${routed} routed`],
        'Defaults'
      );
    },
    groups: [
      { id: 'prompts-toolbar', label: 'Toolbar buttons' },
      { id: 'prompts-add', label: 'Add buttons' },
      { id: 'prompts-primary', label: 'Primary operations' },
      { id: 'prompts-polish', label: 'Polish operations' },
    ],
    Component: PromptsTab,
  },
  {
    id: 'chat',
    label: 'Chat',
    icon: MessageCircleMore,
    summary: ({ chat }) => {
      const preset = chat.presets.find((p) => p.id === chat.activePresetId) ?? chat.presets[0];
      return preset?.name.trim() || 'Defaults';
    },
    groups: [
      { id: 'chat-ai', label: 'AI' },
      { id: 'chat-display', label: 'Display' },
      { id: 'chat-preset', label: 'Preset' },
      { id: 'chat-world-info', label: 'World info' },
      { id: 'chat-prompts', label: 'Prompts' },
      { id: 'chat-prompt-order', label: 'Prompt order' },
      { id: 'chat-guides', label: 'Guides' },
      { id: 'chat-summaries', label: 'Summaries' },
    ],
    Component: ChatTab,
  },
  {
    id: 'agent',
    label: AGENT_NAME,
    icon: Bot,
    summary: (draft) =>
      `Review ${onOff(draft.requireAgentReview)} · Skills ${onOff(draft.agentSkillsEnabled)}`,
    groups: [
      { id: 'agent-model', label: 'Model' },
      { id: 'agent-edits', label: 'Edits' },
      { id: 'agent-mascot', label: 'Mascot' },
      { id: 'agent-persona', label: 'Writing personas' },
      { id: 'agent-skills', label: 'Skills' },
      { id: 'agent-glossary', label: 'Tools glossary' },
    ],
    Component: AgentTab,
  },
  {
    id: 'appearance',
    label: 'Appearance',
    icon: Palette,
    summary: () => 'Themes',
    groups: [
      { id: 'appearance-light', label: 'Light themes' },
      { id: 'appearance-dark', label: 'Dark themes' },
    ],
    Component: AppearanceTab,
  },
  {
    id: 'editor',
    label: 'Editor',
    icon: SquarePen,
    summary: (draft) =>
      `${draft.defaultChatPanel === 'agent' ? AGENT_NAME : 'Orion'} chat · Spellcheck ${onOff(draft.spellcheckEnabled)}`,
    groups: [
      { id: 'editor-chat', label: 'Chat panel' },
      { id: 'editor-links', label: 'Links and previews' },
      { id: 'editor-export', label: 'Export' },
      { id: 'editor-roleplay', label: 'Roleplay colors' },
      { id: 'editor-macros', label: 'Name macros' },
      { id: 'editor-spellcheck', label: 'Spellcheck' },
    ],
    Component: EditorTab,
  },
  {
    id: 'sections',
    label: 'Sections',
    icon: LayoutGrid,
    summary: (draft) =>
      draft.hiddenSections.length > 0 ? `${draft.hiddenSections.length} hidden` : 'All shown',
    Component: SectionsTab,
  },
  {
    id: 'studio',
    label: 'Creation Studio',
    icon: Wand2,
    summary: ({ studio }) =>
      joinOr(
        [
          !studio.enabledFields.first_mes && 'No first message',
          !studio.enabledFields.mes_example && 'No examples',
          studio.tags.hideNsfw && 'NSFW hidden',
        ],
        'All fields'
      ),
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
    summary: () => 'Export or import settings',
    groups: [
      { id: 'backup-export', label: 'Export settings' },
      { id: 'backup-import', label: 'Import settings' },
    ],
    Component: BackupTab,
  },
];
