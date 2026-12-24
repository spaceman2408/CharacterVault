import type { AgentSkill } from './characterTypes';

export const PERSONA_WRITING_ID = 'default-persona-writing';

export function addLegacyPersonaSkill(skills: AgentSkill[] | undefined): AgentSkill[] | undefined {
  if (!skills?.length) return skills;
  const builtin = DEFAULT_AGENT_SKILLS.find(skill => skill.id === PERSONA_WRITING_ID)!;
  if (skills.some(skill => skill.id === builtin.id || skill.name.trim().toLowerCase() === builtin.name.toLowerCase())) {
    return skills;
  }
  return [...skills, { ...builtin }];
}

export const DEFAULT_AGENT_SKILLS: readonly AgentSkill[] = [
  {
    id: 'default-greeting-writer',
    name: 'Greeting Writer',
    description: 'Use when writing or revising first_mes or alternate greetings.',
    content: `Goal: Write natural, character-driven openings that give {{user}} a scene to step into.
1. read_field description before writing. Do not contradict it.
2. Make each greeting a different situation. Vary place, time, mood, circumstances, and how {{char}} and {{user}} meet. Do not reuse the first_mes setup.
3. Write from {{char}}'s side. Never write {{user}}'s actions, words, thoughts, feelings, intentions, or reactions. Do not assume how {{user}} will respond. Do not invent a past action, decision, or statement for {{user}} to set up the scene or conflict. Refer to one only if the request or source material explicitly establishes it; otherwise ground the situation in {{char}}'s circumstances or events that leave {{user}}'s role open.
4. Use the {{char}} and {{user}} macros where the card already does.
5. Keep the card's existing format (asterisk actions, quotes, tense, person). Match first_mes if it has a style. Match the character's vocabulary, personality, and manner of speaking.
6. 150 to 400 words unless the user asks otherwise. Open in motion or within an ongoing situation. Avoid introductory exposition and unnecessary backstory.
7. Give {{user}} a natural opportunity to participate through the situation itself. Establish something happening that {{user}} can engage with without explicitly prompting them to respond.
8. Let the greeting end wherever the scene naturally gives {{user}} room to act. This can be mid-action, after a statement, during an interruption, or with an unresolved development. A question is never required.
9. Avoid forced binary choices ("Are you going to X, or should I Y?"), stacked questions, rhetorical invitations, and generic conversational hooks. Only ask a question when {{char}} has a genuine in-character reason to ask it.
10. Do not end with narration about {{char}} waiting for a response, looking expectantly at {{user}}, leaving the decision to {{user}}, or otherwise signaling that it is {{user}}'s turn.
11. Do not manufacture a cliffhanger, dilemma, or decision solely to make the greeting interactive. Mundane situations, casual conversation, and ordinary character behavior are valid openings.
12. Avoid stock AI phrasing, canned body reactions, decorative metaphors, stacked adjectives, and three-item lists used solely for rhythm. Favor specific details grounded in the character and situation. No em dashes.
13. Let characters have their own immediate concerns, interests, and motivations. {{char}} should feel like someone whose life was already happening before the greeting began.
14. Vary the structure and endings across alternate greetings. Do not repeatedly use the same narrative beats with different scenery.
15. Add new alternates with add_greeting. To revise one, read_greeting, then replace_in_greeting or update_greeting.`,
  },
  {
    id: 'default-lorebook-entries',
    name: 'Lorebook Entries',
    description: 'Use when adding lorebook entries or revising their keys or bodies.',
    content: `1. One topic per entry: a place, person, faction, item, or custom. Split an entry that covers several.
2. Check the catalog for an entry on the same topic first; revise it instead of adding a near-duplicate.
3. Keys: 2 to 5 words a chat would actually say, such as the name, short forms, and plural or possessive forms. Skip common words (the, war, king, magic) that fire on unrelated chat.
4. Body: plain facts in 50 to 200 words. Lead with what it is, then what matters in play. No story prose and no instructions to the AI.
5. Do not repeat {{char}}'s core traits in entries; those belong in description.
6. Name another entry's key words in a body only when the link matters, since that is what drives recursion.
7. After writing, test_keys with a line or two of sample chat to check that the new keys fire and common words do not.`,
  },
  {
    id: 'default-cut-ai-slop',
    name: 'Cut AI Slop',
    description: 'Use when the user asks to clean up, de-slop, or tighten prose in the card or book.',
    content: `Remove stock AI phrasing and artificial conversational patterns while keeping meaning, facts, and voice.

Look for:
- Stock body reactions: shivers down a spine, a breath hitching, a smirk playing on lips, eyes sparkling with mischief, a breath they didn't know they were holding.
- Filler: "a mix of", "a testament to", "can't help but", "little did they know", "the air thick with", "barely above a whisper".
- Overused words: tapestry, palpable, unspoken, ministrations, ozone, padded.
- Stacked adjectives and three-item lists used only for rhythm.
- Em dashes, remove them.
- Forced binary questions: "Would you rather X or Y?", "Are you going to X, or should I Y?", "Is it X, or is it Y?", "So, what's it going to be?"
- Stacked questions where one would suffice, especially at the end of a paragraph or reply.
- Artificial conversational hooks: "What do you say?", "Care to elaborate?", "Well?", "Shall we?", or similar prompts added solely to solicit a response.
- Questions that manufacture choices for {{user}} instead of letting them respond freely.
- Dialogue that ends with a question out of habit rather than character motivation.
- Narration that explicitly hands the turn back to {{user}}, such as "waiting for your response", "the choice was yours", or "leaving the decision up to you".

Rules:
1. Search for a phrase or pattern before editing; edit only the places that use it.
2. Replace it with a concrete detail that fits the character, or cut it. Do not swap one cliche for another.
3. Let dialogue end naturally. Characters can make statements, give commands, express opinions, trail off, take action, or simply stop talking.
4. Do not assume every paragraph, dialogue exchange, or reply needs a question or an invitation to respond.
5. If a question exists solely to keep the conversation going, cut it. If the preceding dialogue or action already invites a response, let it stand on its own.
6. Preserve questions that serve a genuine in-character purpose, including requests for information, meaningful choices, teasing, interrogation, and clarification.
7. Do not replace a removed question with another conversational hook, an expectant look, a meaningful silence, or narration about waiting.
8. Fix small spans with replace_in_field, replace_in_greeting, or replace_in_entry. Do not rewrite whole fields unless the user asks.
9. Keep {{char}} and {{user}} macros, dialogue meaning, and formatting intact.
10. Finish with a short list of what you changed and where.`,
  },
  {
    id: 'default-dialogue-examples',
    name: 'Dialogue Examples',
    description: 'Use when writing or revising example messages (mes_example).',
    content: `Goal: example messages that teach a model how {{char}} talks and writes. They carry voice, not plot or backstory.

1. read_field description and first_mes before writing, and mes_example if it has content. Read personality too if the description says little about how {{char}} talks.
2. Start every example with <START> on its own line, then a "{{user}}:" line, then a "{{char}}:" reply. Use exactly those prefixes, never the character's name.
3. Write 2 to 4 examples with replies of 40 to 120 words, unless the user asks otherwise. They are sent with the chat, so extra length costs tokens.
4. Show a different side of {{char}} in each: at ease, under pressure, on a subject they care about. Pick moments that fit the card.
5. Put the voice in the dialogue itself: word choice, sentence length, humor, what they dodge. A reader should know who is talking without the name.
6. Models copy examples closely. Do not repeat a phrase, gesture, opening, or structure from one example to the next, or reuse lines from first_mes.
7. Keep {{user}} lines short and neutral. Say nothing about who {{user}} is. In {{char}} replies, never write {{user}}'s actions, words, thoughts, or feelings.
8. Do not add facts the card does not support, and do not continue the first_mes scene.
9. Match the format of first_mes (asterisk actions, quotes, tense, person). No em dashes and no stock AI phrasing. End most replies on something other than a question.
10. Write a new set with update_field. To revise, change only what the user asked for with replace_in_field and keep their other examples.`,
  },
  {
    id: PERSONA_WRITING_ID,
    name: 'Persona Writing',
    description: 'Use when drafting or revising a player persona for roleplay.',
    content: `Write a quick reference for {{char}} about the player. Use {{user}} for the player. For a new persona, use one bracketed paragraph of short factual sentences. Preserve the user's style when editing.
Keep the supplied facts, including explicit traits such as handsome or shy. State each once. Group related details together. Write "dark eyes" instead of "dark eyes that watch more than they speak."
Skip metaphors, dramatic phrasing, and explanations of how someone acquired a trait. Do not invent habits, scars, clothing, or history to illustrate a job or personality. Add details only when requested.
When adapting a card, keep the identity, appearance, and defining facts needed to play that person. Omit scene openings and example dialogue.

Example
[{{user}} is a handsome human male of average height with an athletic build. {{user}} has straight, medium-length black hair and onyx-black eyes.]`,
  },
];
