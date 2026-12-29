import { useEffect, useState } from 'react';
import { generatePortraitThumbnail } from '../../utils/thumbnail';

/** A copy of the picture sized for the chat's large portraits. Undefined until it is ready, or without an image. */
export function useSharpPortrait(image: string | undefined): string | undefined {
  const [made, setMade] = useState<{ image: string; portrait: string } | null>(null);

  useEffect(() => {
    if (!image) return;
    let current = true;
    generatePortraitThumbnail(image, 320, 480).then(
      (portrait) => {
        if (current) setMade({ image, portrait });
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [image]);

  return made && made.image === image ? made.portrait : undefined;
}
