export interface MacroNames {
  char: string;
  user: string;
}

export const DEFAULT_USER_NAME = 'User';

export function applyChatMacros(text: string, names: MacroNames): string {
  return text
    .replace(/\{\{char\}\}|<BOT>/gi, names.char)
    .replace(/\{\{user\}\}|<USER>/gi, names.user);
}
