import { useState } from 'react';

/** Lets people clear the field while typing. Only allowed numbers are passed on. */
export function NumberInput({ value, min, max, step = 1, onChange, ...rest }: {
  value: number; min: number; max: number; step?: number; onChange: (value: number) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  return (
    <input {...rest} type="number" className="input" min={min} max={max} step={step} value={text ?? value}
      onChange={(event) => {
        setText(event.target.value);
        if (event.target.value && event.target.validity.valid) onChange(event.target.valueAsNumber);
      }}
      onBlur={() => setText(null)} />
  );
}
