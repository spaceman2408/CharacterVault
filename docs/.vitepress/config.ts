import { defineConfig } from 'vitepress'

export default defineConfig({
  title: 'Docs',
  description: 'AI Character Management Suite',
  base: '/docs/',
  srcDir: '.',
  outDir: '../dist/docs',
  cleanUrls: true,
  markdown: {
    // Vue would read {{char}} / {{user}} in inline code as template interpolation and render it empty.
    config(md) {
      const renderCodeInline = md.renderer.rules.code_inline!
      md.renderer.rules.code_inline = (tokens, idx, options, env, self) => {
        tokens[idx].attrSet('v-pre', '')
        return renderCodeInline(tokens, idx, options, env, self)
      }
    },
  },
  head: [
    ['link', { rel: 'icon', type: 'image/png', sizes: '48x48', href: '/docs/favicon-48.png' }],
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/docs/CharacterVaultFavicon.svg' }],
    ['link', { rel: 'apple-touch-icon', href: '/docs/apple-touch-icon.png' }],
  ],
  themeConfig: {
    logo: { light: '/CharacterVaultLogo.png', dark: '/CharacterVaultLogoDark.png', alt: 'CharacterVault' },
nav: [
      { text: 'App', link: 'https://vault.charactervault.app' },
      { text: 'GitHub', link: 'https://github.com/spaceman2408/CharacterVault' },
    ],
    sidebar: [
      {
        text: 'Getting Started',
        items: [
          { text: 'Introduction', link: '/' },
          { text: 'Installation', link: '/getting-started/installation' },
          { text: 'Creating & Editing Characters', link: '/getting-started/creating-characters' },
        ],
      },
{
        text: 'Features',
        items: [
          { text: 'Chat', link: '/features/chat' },
          { text: 'AI Creation Studio', link: '/features/ai-creation-studio' },
          { text: 'AI Assistant Orion', link: '/features/ai-assistant' },
          { text: 'Vega (AI agent)', link: '/features/ai-agent' },
          { text: 'AI Context Panel', link: '/features/ai-context' },
          { text: 'Editor & AI Toolkit', link: '/features/editor' },
          { text: 'Editor Controls', link: '/features/editor-controls' },
          { text: 'Greetings Editor', link: '/features/greetings-editor' },
          { text: 'Lorebook Editor', link: '/features/lorebook-editor' },
          { text: 'Recursion Map Guide', link: '/features/recursion-map-guide' },
          { text: 'Lorebook Vault', link: '/features/lorebook-vault' },
          { text: 'Personas', link: '/features/personas' },
          { text: 'Creator Notes Preview', link: '/features/creator-notes' },
          { text: 'SillyTavern Companion', link: '/features/companion' },
          { text: 'Import & Export', link: '/features/import-export' },
          { text: 'Snapshots & Rollback', link: '/features/snapshots-history' },
          { text: 'Vault Organization', link: '/features/vault-organization' },
        ],
      },
      {
        text: 'Configuration',
        items: [
          { text: 'AI Setup', link: '/configuration/ai-setup' },
          { text: 'API Key Safety', link: '/configuration/api-key-safety' },
          { text: 'Reasoning Effort', link: '/configuration/reasoning-effort' },
          { text: 'Sampler Settings', link: '/configuration/sampler-settings' },
          { text: 'Section Layout', link: '/configuration/section-layout' },
        ],
      },


      {
        text: 'More',
        items: [
          { text: "What's New", link: '/whats-new' },
          { text: 'FAQ', link: '/faq' },
          { text: 'Privacy', link: '/privacy' },
          { text: 'Changelog', link: '/changelog' },
          { text: 'Release 2.0.0', link: '/releases/v2.0.0' },
          { text: 'Release 1.12.0', link: '/releases/v1.12.0' },
          { text: 'Release 1.11.1', link: '/releases/v1.11.1' },
          { text: 'Release 1.11.0', link: '/releases/v1.11.0' },
          { text: 'Release 1.10.0', link: '/releases/v1.10.0' },
          { text: 'Older releases', link: 'https://github.com/spaceman2408/CharacterVault/releases' },
        ],
      },
    ],
    socialLinks: [
      { icon: 'github', link: 'https://github.com/spaceman2408/CharacterVault' },
    ],
    search: {
      provider: 'local',
    },
    footer: {
      message: '<a href="/docs/privacy">Privacy</a>',
      copyright: 'Copyright © 2026 spaceman2408',
    },
  },
})
