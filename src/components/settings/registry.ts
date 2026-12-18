/**
 * @fileoverview Settings tab registry — add new tabs here.
 * @module components/settings/registry
 */

import { Brain, Download, LayoutGrid, MessageCircleMore, MessageSquare, Palette, ScrollText, Sliders, Wand2 } from 'lucide-react';
import { AIConfigTab } from './tabs/AIConfigTab';
import { BackupTab } from './tabs/BackupTab';
import { ChatTab } from './tabs/ChatTab';
import { PromptsTab } from './tabs/PromptsTab';
import { SamplerTab } from './tabs/SamplerTab';
import { SectionsTab } from './tabs/SectionsTab';
import { SkillsTab } from './tabs/SkillsTab';
import { CreationStudioTab } from './tabs/CreationStudioTab';
import { WorkspaceTab } from './tabs/WorkspaceTab';
import type { SettingsTabModule } from './types';

/**
 * Ordered list of settings tabs.
 * To add a new tab: create `tabs/FooTab.tsx`, then append an entry here.
 */
export const SETTINGS_TABS: SettingsTabModule[] = [
  { id: 'ai', label: 'AI Config', icon: Brain, Component: AIConfigTab },
  { id: 'sampler', label: 'Sampler', icon: Sliders, Component: SamplerTab },
  { id: 'prompts', label: 'Prompts', icon: MessageSquare, Component: PromptsTab },
  { id: 'chat', label: 'Chat', icon: MessageCircleMore, Component: ChatTab },
  { id: 'workspace', label: 'Character Workspace', icon: Palette, Component: WorkspaceTab },
  { id: 'skills', label: 'Agent Skills', icon: ScrollText, Component: SkillsTab },
  { id: 'studio', label: 'Creation Studio', icon: Wand2, Component: CreationStudioTab },
  { id: 'sections', label: 'Sections', icon: LayoutGrid, Component: SectionsTab },
  { id: 'backup', label: 'Backup', icon: Download, Component: BackupTab },
];
