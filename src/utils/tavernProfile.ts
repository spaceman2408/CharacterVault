const LOOPBACK = /^(https?:\/\/)(?:127\.0\.0\.1|\[::1\])(?=[:/])/;

const canonical = (profile: string) => profile.replace(LOOPBACK, '$1localhost');

/** localhost and 127.0.0.1 open the same SillyTavern, so links made through one still hold through the other. */
export function sameTavernProfile(a: string | undefined, b: string | undefined): boolean {
  return a !== undefined && b !== undefined && canonical(a) === canonical(b);
}
