import { countMessages, type ChatBranch, type MacroNames } from '../../services/chat';
import { messageSnippet } from '../../services/chat/macros';

const TITLE_IN_QUESTION = 60;

export function branchFirstLine(branch: ChatBranch, names: MacroNames): string {
  return messageSnippet(branch.nodes[0], names) || 'Empty message';
}

export function branchTitle(branch: ChatBranch, names: MacroNames): string {
  return branch.parent ? (branch.name ?? branchFirstLine(branch, names)) : 'Main';
}

export function deleteBranchQuestion(branch: ChatBranch, names: MacroNames): { title: string; message: string } {
  const all = [branch];
  for (const one of all) all.push(...one.children);
  const messages = all.reduce((sum, one) => sum + one.nodes.length, 0);
  const others = all.length - 1;
  const title = branchTitle(branch, names);
  return {
    title: `Delete ${title.length > TITLE_IN_QUESTION ? `${title.slice(0, TITLE_IN_QUESTION).trimEnd()}…` : title}?`,
    message: `${countMessages(messages)} will be deleted${
      others === 0 ? '' : `, including ${others === 1 ? '1 branch that comes' : `${others} branches that come`} off it`
    }.`,
  };
}
