export function star(radius: number): string {
  return Array.from({ length: 10 }, (_, i) => {
    const angle = Math.PI * (i / 5 - 0.5);
    const reach = i % 2 ? radius * 0.52 : radius;
    return `${i ? 'L' : 'M'}${(reach * Math.cos(angle)).toFixed(2)} ${(reach * Math.sin(angle)).toFixed(2)}`;
  }).join('') + 'Z';
}
