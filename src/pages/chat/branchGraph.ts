import type { ChatBranch } from '../../services/chat';

export interface BranchGraphLine {
  lane: number;
  /** On the way from the main chat to the current branch. */
  active: boolean;
}

export interface BranchGraphRow {
  branch: ChatBranch;
  /** How many branches it is away from the main chat. */
  lane: number;
  active: boolean;
  /** Lines of earlier branches that go on past this row. */
  through: BranchGraphLine[];
  /** Whether a line leaves this row for the branches that come off it. */
  below: BranchGraphLine | null;
}

/** Rows of the side panel's graph, top to bottom. `list` has each branch before the ones that come off it. */
export function branchGraph(list: readonly ChatBranch[], current: ChatBranch | undefined): BranchGraphRow[] {
  const activeChild = new Map<ChatBranch, ChatBranch>();
  const active = new Set<ChatBranch>();
  for (let branch = current; branch; branch = branch.parent ?? undefined) {
    active.add(branch);
    if (branch.parent) activeChild.set(branch.parent, branch);
  }
  /** The open branches above the row being drawn, with how many of their own branches are still to come. */
  const above: { branch: ChatBranch; left: number; activeLeft: boolean }[] = [];
  return list.map((branch) => {
    while (above.length > 0 && above[above.length - 1].branch !== branch.parent) above.pop();
    const parent = above.at(-1);
    if (parent) {
      parent.left -= 1;
      if (activeChild.get(parent.branch) === branch) parent.activeLeft = false;
    }
    const through = above.flatMap(({ left, activeLeft }, lane) => (left > 0 ? [{ lane, active: activeLeft }] : []));
    const lane = above.length;
    const below = branch.children.length > 0 ? { lane, active: activeChild.has(branch) } : null;
    above.push({ branch, left: branch.children.length, activeLeft: activeChild.has(branch) });
    return { branch, lane, active: active.has(branch), through, below };
  });
}
