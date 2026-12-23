import letters from '../../assets/logo-letters.webp?inline';
import letterV from '../../assets/logo-v.webp?inline';

function mask(src: string) {
  const value = `url("${src}") left / auto 100% no-repeat`;
  return { mask: value, WebkitMask: value };
}

/** Image masks, because browsers draw inline SVG shapes this small with rough edges. */
export function VaultLogo({ className = '', label, markOnly = false }: { className?: string; label?: string; markOnly?: boolean }) {
  return (
    <span className={`relative forced-color-adjust-none ${className}`} style={{ aspectRatio: markOnly ? '59 / 60' : '696 / 112' }}
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <span className="absolute inset-0 bg-fg" style={mask(letters)} />
      <span className="absolute inset-0 bg-accent" style={mask(letterV)} />
    </span>
  );
}
