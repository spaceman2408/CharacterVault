import React, { useState } from 'react';

interface NumberInputProps {
  id: string;
  /** A string keeps formatting such as trailing zeros. */
  value: number | string;
  min: number;
  max: number;
  step?: number;
  className: string;
  ariaLabel?: string;
  onChange: (value: number) => void;
}

/** Shows the raw text while typing, then the saved value on blur. */
export function NumberInput({ id, value, min, max, step, className, ariaLabel, onChange }: NumberInputProps): React.ReactElement {
  const [text, setText] = useState<string>();
  return (
    <input
      id={id}
      type="number"
      min={min}
      max={max}
      step={step}
      aria-label={ariaLabel}
      value={text ?? value}
      onChange={(event) => {
        setText(event.target.value);
        if (event.target.value) onChange(Number(event.target.value));
      }}
      onBlur={() => setText(undefined)}
      className={className}
    />
  );
}
