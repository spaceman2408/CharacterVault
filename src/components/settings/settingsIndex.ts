import { CONTEXT_LENGTH_PRESETS } from '../../db/characterTypes';
import { getOpenRouterPinnedHost, isOpenRouterBaseUrl } from '../../services/providers';
import { builtinPresetForUrl } from './config/aiBaseUrlPresets';
import type { SettingsDraft, SettingsTabId } from './types';
import { AGENT_NAME } from '../../utils/agentName';

export interface SettingVisibility {
  shown: boolean;
  why?: string;
}

/** Search metadata for one setting. Not a form schema: the tabs still render their own controls. */
export interface SettingEntry {
  id: string;
  section: SettingsTabId;
  groupId: string;
  group: string;
  label: string;
  desc?: string;
  keywords?: string;
  /** Element to scroll to; defaults to `id`, falling back to the group when the row has no anchor. */
  target?: string;
  when?: (draft: SettingsDraft) => SettingVisibility;
}

const presetId = (draft: SettingsDraft) => builtinPresetForUrl(draft.ai.baseUrl)?.id;
const isOpenRouter = (draft: SettingsDraft) => isOpenRouterBaseUrl(draft.ai.baseUrl);

const shownIf = (shown: boolean, why: string): SettingVisibility => (shown ? { shown } : { shown, why });

const onOpenRouter = (draft: SettingsDraft) => shownIf(isOpenRouter(draft), 'Shown with OpenRouter');
const onNano = (draft: SettingsDraft) => shownIf(presetId(draft) === 'nano-gpt', 'Shown with Nano-GPT');

const PRESET_CONTEXT_VALUES = new Set<number>(CONTEXT_LENGTH_PRESETS.map((p) => p.value));

type GroupEntries = Omit<SettingEntry, 'section' | 'groupId' | 'group'>[];

function group(
  section: SettingsTabId,
  groupId: string,
  groupLabel: string,
  entries: GroupEntries,
  rowsHaveAnchors = true
): SettingEntry[] {
  return entries.map((entry) => ({
    ...entry,
    section,
    groupId,
    group: groupLabel,
    target: entry.target ?? (rowsHaveAnchors ? entry.id : groupId),
  }));
}

export const SETTINGS_INDEX: SettingEntry[] = [
  ...group('ai', 'ai-endpoint', 'Endpoint', [
    { id: 'ai-preset', label: 'Preset', desc: 'Save or switch a saved endpoint and model.', keywords: 'saved presets' },
    { id: 'ai-endpoint-row', label: 'Endpoint', keywords: 'provider service nano-gpt openrouter openai gemini deepseek lm studio local' },
    { id: 'ai-base-url-row', label: 'Base URL', desc: 'Any OpenAI-compatible endpoint.', keywords: 'api url custom' },
    { id: 'ai-api-key-row', label: 'API key', keywords: 'secret token key' },
    {
      id: 'ai-nano-sign-in',
      label: 'Sign in with NanoGPT',
      keywords: 'login oauth key',
      when: onNano,
    },
    { id: 'ai-model-row', label: 'Model', desc: 'Fetch models from the endpoint.', keywords: 'fetch models list' },
    {
      id: 'ai-host-row',
      label: 'Host',
      desc: 'Pick which host or provider serves the model.',
      keywords: 'provider pin',
      when: (draft) =>
        shownIf(
          !!draft.ai.modelId && (isOpenRouter(draft) || presetId(draft) === 'nano-gpt'),
          'Shown with a model on OpenRouter or Nano-GPT'
        ),
    },
    {
      id: 'ai-pinned-only',
      label: 'Only use this host',
      desc: 'Fail instead of falling back when it’s down or busy.',
      keywords: 'provider pin fallback',
      when: (draft) =>
        shownIf(
          isOpenRouter(draft) && !!getOpenRouterPinnedHost(draft.ai),
          'Shown when a host is picked on OpenRouter'
        ),
    },
    {
      id: 'ai-min-quant',
      label: 'Minimum quantization',
      desc: 'Skips hosts below this precision.',
      keywords: 'quant precision fp8 bits',
      when: onOpenRouter,
    },
    {
      id: 'ai-hide-unknown-quant',
      label: 'Hide unknown',
      desc: 'Also skips hosts that don’t list their precision.',
      keywords: 'quantization precision',
      when: onOpenRouter,
    },
  ]),
  ...group('ai', 'ai-openrouter', 'OpenRouter', [
    { id: 'ai-or-sort', label: 'Host priority', keywords: 'sort cheapest fastest latency balanced price', when: onOpenRouter },
    { id: 'ai-or-exacto', label: `Always use Exacto for ${AGENT_NAME}`, keywords: 'agent tool calls cache', when: onOpenRouter },
    { id: 'ai-or-no-training', label: 'No training on prompts', keywords: 'privacy data collection', when: onOpenRouter },
    { id: 'ai-or-zdr', label: 'Zero data retention only', keywords: 'privacy zdr', when: onOpenRouter },
    { id: 'ai-or-free', label: 'Free models only', keywords: 'free $0 cost', when: onOpenRouter },
  ]),
  ...group('ai', 'ai-nanogpt', 'NanoGPT', [
    { id: 'ai-nano-sub-only', label: 'Subscription models only', keywords: 'paid models', when: onNano },
    { id: 'ai-nano-paygo', label: 'Pay-as-you-go billing', keywords: 'billing subscription', when: onNano },
    { id: 'ai-nano-cache', label: 'Cache-capable provider routing', keywords: 'prompt caching cost', when: onNano },
  ]),
  ...group(
    'ai',
    'ai-account',
    'Account',
    [
      {
        id: 'ai-account-balance',
        label: 'Balance and usage',
        keywords: 'credits account subscription quota',
        when: (draft) =>
          shownIf(
            ['nano-gpt', 'synthetic', 'openrouter'].includes(presetId(draft) ?? ''),
            'Shown with Nano-GPT, Synthetic or OpenRouter'
          ),
      },
    ],
    false
  ),
  ...group('ai', 'ai-generation', 'Generation', [
    { id: 'ai-streaming', label: 'Streaming', keywords: 'stream' },
    { id: 'ai-reasoning', label: 'Reasoning', keywords: 'thinking' },
    {
      id: 'ai-reasoning-effort-row',
      label: 'Effort',
      desc: 'How hard the model thinks.',
      keywords: 'reasoning effort thinking',
      when: (draft) => shownIf(!!draft.ai.enableReasoning, 'Shown while Reasoning is on'),
    },
    { id: 'ai-show-reasoning', label: 'Show reasoning', keywords: 'thinking' },
  ]),
  ...group('ai', 'ai-sampler', 'Sampler', [
    { id: 'sampler-quick', label: 'Quick preset', desc: 'Sets temperature, top P and max tokens.', keywords: 'creative balanced factual' },
    { id: 'sampler-temperature', label: 'Temperature' },
    { id: 'sampler-top-p', label: 'Top P', keywords: 'nucleus' },
    { id: 'sampler-max-tokens', label: 'Max tokens', keywords: 'output length response' },
    { id: 'sampler-context', label: 'Context length', keywords: 'window tokens' },
    {
      id: 'sampler-context-custom',
      label: 'Custom context tokens',
      keywords: 'context length',
      when: (draft) =>
        shownIf(
          !PRESET_CONTEXT_VALUES.has(draft.sampler.contextLength),
          'Shown with a custom context length'
        ),
    },
  ]),
  ...group('ai', 'ai-clear', 'Clear AI settings', [
    {
      id: 'ai-clear-row',
      label: 'Clear AI settings',
      desc: 'Keys are stored in this browser. Removes key, URL and model.',
      keywords: 'security reset delete remove key',
    },
  ]),

  ...group(
    'prompts',
    'prompts-toolbar',
    'Toolbar buttons',
    [
      { id: 'prompts-toolbar-order', label: 'Toolbar buttons', desc: 'Order, remove and edit the buttons.', keywords: 'inline toolbar more menu reset' },
    ],
    false
  ),
  ...group(
    'prompts',
    'prompts-add',
    'Add buttons',
    [
      { id: 'prompts-toolbar-custom', label: 'New custom button', keywords: 'add button custom prompt built-in' },
    ],
    false
  ),
  ...group(
    'prompts',
    'prompts-primary',
    'Primary operations',
    [
      { id: 'prompts-expand', label: 'Expand prompt', keywords: 'model routing' },
      { id: 'prompts-rewrite', label: 'Rewrite prompt', keywords: 'model routing' },
      { id: 'prompts-instruct', label: 'Instruct prompt', keywords: 'model routing' },
    ],
  ),
  ...group(
    'prompts',
    'prompts-polish',
    'Polish operations',
    [
      { id: 'prompts-shorten', label: 'Shorten prompt', keywords: 'more menu' },
      { id: 'prompts-lengthen', label: 'Lengthen prompt', keywords: 'more menu' },
      { id: 'prompts-vivid', label: 'Vivid prompt', keywords: 'more menu' },
      { id: 'prompts-emotion', label: 'Emotion prompt', keywords: 'more menu' },
      { id: 'prompts-grammar', label: 'Grammar prompt', keywords: 'more menu spelling' },
    ],
  ),

  ...group('chat', 'chat-ai', 'Chat AI', [
    { id: 'chat-ai-preset-row', label: 'Chat AI preset', keywords: 'model endpoint switch' },
    { id: 'chat-ai-model-row', label: 'Chat model', keywords: 'ai' },
    { id: 'chat-ai-thinking-row', label: 'Chat thinking', keywords: 'reasoning effort' },
    { id: 'chat-ai-sampler-row', label: 'Chat sampler', keywords: 'temperature top p max tokens context length' },
  ]),
  ...group('chat', 'chat-display', 'Display', [
    { id: 'chat-style-row', label: 'Message style', keywords: 'flat bubbles document look theme' },
    { id: 'chat-text-size-row', label: 'Chat text size', keywords: 'font bigger smaller zoom readability' },
    { id: 'chat-width-row', label: 'Chat width', keywords: 'column wide narrow layout' },
    { id: 'chat-enter-to-send', label: 'Enter sends', keywords: 'keyboard newline ctrl enter phone mobile' },
  ]),
  ...group('chat', 'chat-preset', 'Chat preset', [
    { id: 'chat-preset-select-row', label: 'Active chat preset', keywords: 'switch duplicate delete' },
    { id: 'chat-preset-name-row', label: 'Chat preset name', keywords: 'rename' },
    { id: 'chat-preset-share', target: 'chat-preset', label: 'Export or import chat presets', keywords: 'share file json' },
  ]),
  ...group('chat', 'chat-world-info', 'World info', [
    { id: 'chat-wi-scanDepth-row', label: 'Scan depth', keywords: 'lorebook world info' },
    { id: 'chat-wi-budgetPercent-row', label: 'World info budget', keywords: 'lorebook percent context' },
    { id: 'chat-wi-budgetCap-row', label: 'World info budget cap', keywords: 'lorebook tokens' },
    { id: 'chat-wi-maxRecursionSteps-row', label: 'Max recursion steps', keywords: 'lorebook world info' },
    { id: 'chat-wi-minActivations-row', label: 'Min activations', keywords: 'lorebook world info' },
    { id: 'chat-wi-recursive-row', label: 'Recursive scan', keywords: 'lorebook world info' },
    { id: 'chat-wi-includeNames-row', label: 'Include names', keywords: 'lorebook world info' },
    { id: 'chat-wi-caseSensitive-row', label: 'Case-sensitive keys', keywords: 'lorebook world info' },
    { id: 'chat-wi-matchWholeWords-row', label: 'Match whole words', keywords: 'lorebook world info' },
    { id: 'chat-wi-useGroupScoring-row', label: 'Use group scoring', keywords: 'lorebook world info' },
  ]),
  ...group('chat', 'chat-prompts', 'Chat prompts', [
    { id: 'chat-system-prompt-row', label: 'Chat system prompt' },
    { id: 'chat-prefer-card-system', label: "Use the card's system prompt", keywords: 'original' },
    { id: 'chat-post-history-row', label: 'Post-history instructions', keywords: 'jailbreak' },
    { id: 'chat-prefer-card-post-history', label: "Use the card's post-history instructions", keywords: 'original' },
    { id: 'chat-continue-row', label: 'Continue prompt' },
    { id: 'chat-impersonate-row', label: 'Impersonate prompt' },
  ]),
  ...group('chat', 'chat-prompt-order', 'Prompt order', [
    { id: 'chat-prompt-order-list', target: 'chat-prompt-order', label: 'Prompt order', keywords: 'blocks reorder chat' },
  ]),
  ...group('chat', 'chat-guides', 'Guides', [
    { id: 'chat-guides-on', label: 'Guide buttons', keywords: 'guided generations reply swipe regenerate steer recover' },
    { id: 'chat-guide-prompt-row', target: 'chat-guides', label: 'Guide prompt', keywords: 'guided generations steer' },
    { id: 'chat-guide-model-row', target: 'chat-guides', label: 'Model for guides and Impersonate', keywords: 'guided ai endpoint smarter' },
    { id: 'chat-person-row', target: 'chat-guides', label: 'Impersonate in 1st, 2nd or 3rd person', keywords: 'guided perspective first second third pov' },
  ]),
  ...group('chat', 'chat-summaries', 'Summaries', [
    { id: 'chat-summary-prompt-row', label: 'Summary prompt', keywords: 'summarize memory recap' },
    { id: 'chat-summary-model-row', label: 'Model for summaries', keywords: 'summarize ai endpoint' },
    { id: 'chat-summary-reminder', label: 'Remind me to summarize', keywords: 'summary automatic every messages' },
  ]),
  ...group('agent', 'agent-model', 'Model', [
    { id: 'agent-model-row', label: `Model for ${AGENT_NAME}`, keywords: 'agent endpoint' },
  ]),
  ...group('agent', 'agent-edits', 'Edits', [
    { id: 'agent-review', label: `Review ${AGENT_NAME}'s edits before applying`, keywords: 'agent approve deny stage' },
    { id: 'agent-keep-edits', label: 'Remember earlier edits in the chat', keywords: 'agent tokens history' },
  ]),
  ...group('agent', 'agent-mascot', 'Mascot', [
    {
      id: 'mascot-shown',
      label: 'Show the mascot in the corner',
      desc: `When off, he still appears while ${AGENT_NAME} is busy or waiting somewhere else.`,
      keywords: 'agent sessions pet corner button hide',
    },
  ]),
  ...group('agent', 'agent-persona', 'Writing personas', [
    { id: 'persona-length', label: 'Preferred description length', keywords: 'persona agent compact balanced detailed custom tokens' },
    { id: 'persona-writing', label: 'Writing skill', keywords: 'persona agent instructions' },
  ]),
  ...group(
    'agent',
    'agent-skills',
    'Skills',
    [
      { id: 'agent-skills-on', label: 'Use skills', keywords: 'agent skills' },
      { id: 'agent-skills-list', label: `${AGENT_NAME}'s skills`, desc: 'Add, edit, import and export skills.', keywords: 'agent new import export' },
    ],
  ),
  ...group(
    'agent',
    'agent-glossary',
    'Tools glossary',
    [{ id: 'agent-tools', label: 'Tools glossary', desc: `Every tool ${AGENT_NAME} can use.`, keywords: 'agent tool names reference' }],
    false
  ),

  ...group(
    'appearance',
    'appearance-light',
    'Light themes',
    [{ id: 'appearance-light-themes', label: 'Light theme', keywords: 'appearance color colour look paper pastel sky blue mode' }],
    false
  ),
  ...group(
    'appearance',
    'appearance-dark',
    'Dark themes',
    [{ id: 'appearance-dark-themes', label: 'Dark theme', keywords: 'appearance color colour look black amoled oled violet purple forest green ember orange brown high contrast night mode' }],
    false
  ),

  ...group(
    'editor',
    'editor-chat',
    'Chat panel',
    [{ id: 'editor-default-chat', label: 'Default chat', keywords: `orion ${AGENT_NAME} agent ask ai` }],
  ),
  ...group(
    'editor',
    'editor-links',
    'Links and previews',
    [
      { id: 'editor-image-links', label: 'Open Markdown image links with Ctrl+click', keywords: 'url' },
      { id: 'editor-remote-warning', label: 'Warn about remote content in Creator Notes preview', keywords: 'privacy tracking images' },
    ],
  ),
  ...group(
    'editor',
    'editor-export',
    'Export',
    [{ id: 'editor-export-check', label: 'Check cards before export', keywords: 'checklist mistakes' }],
  ),
  ...group(
    'editor',
    'editor-roleplay',
    'Roleplay colors',
    [
      { id: 'editor-roleplay-on', label: 'Color dialogue, narration, and actions', keywords: 'highlight roleplay' },
      {
        id: 'editor-roleplay-colors',
        label: 'Dialogue, narration and action colors',
        keywords: 'quotes asterisks',
        when: (draft) =>
          shownIf(draft.roleplayHighlight?.enabled ?? true, 'Shown while roleplay colors are on'),
      },
    ],
  ),
  ...group(
    'editor',
    'editor-macros',
    'Name macros',
    [
      { id: 'editor-macro-convert', label: 'Turn typed char and user into macros', keywords: '{{char}} {{user}}' },
      { id: 'editor-macro-colors', label: 'Macro colors', keywords: '{{char}} {{user}}' },
    ],
  ),
  ...group(
    'editor',
    'editor-spellcheck',
    'Spellcheck',
    [
      { id: 'editor-spellcheck-on', label: 'Enable in-editor spellcheck', keywords: 'spelling' },
      {
        id: 'editor-spellcheck-language',
        label: 'Spellcheck language',
        keywords: 'dictionary english',
        when: (draft) => shownIf(draft.spellcheckEnabled, 'Shown while spellcheck is on'),
      },
    ],
  ),

  ...group(
    'sections',
    'sections-order',
    'Tab visibility and order',
    [{ id: 'sections-visibility', label: 'Show, hide and reorder editor sections', keywords: 'tabs fields lorebook' }],
    false
  ),

  ...group(
    'studio',
    'studio-fields',
    'Generation fields',
    [
      { id: 'studio-first-mes', label: 'First Message', keywords: 'greeting generate' },
      { id: 'studio-examples', label: 'Examples', keywords: 'dialogue examples generate' },
    ],
  ),
  ...group(
    'studio',
    'studio-tags',
    'Tag browser',
    [
      { id: 'studio-hide-nsfw', label: 'Hide NSFW tags' },
      { id: 'studio-categories', label: 'Visible categories', keywords: 'tags' },
    ],
  ),
  ...group(
    'studio',
    'studio-prompts',
    'Generation prompts',
    [{ id: 'studio-prompt-editors', label: 'Studio prompts', desc: 'System, name, description, first message and examples.', keywords: 'reset defaults' }],
  ),
  ...group(
    'studio',
    'studio-vortex',
    'Lucky vortex',
    [{ id: 'studio-lucky-vortex', label: 'Show "I\'m Feeling Lucky" vortex animation', keywords: 'random tags' }],
  ),

  ...group('backup', 'backup-export', 'Export settings', [
    { id: 'backup-include-keys', label: 'Include API keys' },
    { id: 'backup-export-file', label: 'Export settings file', keywords: 'download backup json' },
  ]),
  ...group('backup', 'backup-import', 'Import settings', [
    { id: 'backup-import-file', label: 'Import backup file', keywords: 'restore upload json' },
  ]),
];

export interface SettingHit {
  entry: SettingEntry;
  visibility: SettingVisibility;
}

function queryWords(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean);
}

/**
 * Every word of the query must appear in the label, description, keywords or group name.
 * Hits whose label holds every word come first; otherwise index order is kept.
 */
export function searchSettings(
  query: string,
  draft: SettingsDraft,
  index: SettingEntry[] = SETTINGS_INDEX
): SettingHit[] {
  const words = queryWords(query);
  if (words.length === 0) return [];
  const labelMatches = (entry: SettingEntry) => {
    const label = entry.label.toLowerCase();
    return words.every((word) => label.includes(word));
  };
  return index
    .filter((entry) => {
      const haystack = [entry.label, entry.desc, entry.keywords, entry.group]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return words.every((word) => haystack.includes(word));
    })
    .sort((a, b) => Number(labelMatches(b)) - Number(labelMatches(a)))
    .map((entry) => ({ entry, visibility: entry.when?.(draft) ?? { shown: true } }));
}

export interface HighlightPart {
  text: string;
  hit: boolean;
}

/** Split text into runs, marking every case-insensitive occurrence of a query word. */
export function highlightParts(text: string, query: string): HighlightPart[] {
  const words = queryWords(query);
  if (!text) return [];
  if (words.length === 0) return [{ text, hit: false }];
  const lower = text.toLowerCase();
  const marked = new Array<boolean>(text.length).fill(false);
  for (const word of words) {
    let from = lower.indexOf(word);
    while (from !== -1) {
      marked.fill(true, from, from + word.length);
      from = lower.indexOf(word, from + word.length);
    }
  }
  const parts: HighlightPart[] = [];
  for (let i = 0; i < text.length; i++) {
    const last = parts[parts.length - 1];
    if (last && last.hit === marked[i]) last.text += text[i];
    else parts.push({ text: text[i], hit: marked[i] });
  }
  return parts;
}
