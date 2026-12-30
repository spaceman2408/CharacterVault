export const VAULT_LABEL_MAX = 60;

/** The name with its vault label, for telling same-named cards apart in one line. */
export function labeledName({ name, vaultLabel }: { name: string; vaultLabel?: string }): string {
  const label = vaultLabel?.trim();
  return label ? `${name} (${label})` : name;
}
