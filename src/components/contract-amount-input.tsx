"use client";

import { useLayoutEffect, useRef } from "react";

function formatAmount(value: string) {
  const [whole, fraction] = value.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return fraction === undefined ? grouped : `${grouped},${fraction}`;
}

export function ContractAmountInput({ value, onChange, className, invalid, describedBy }: {
  value: string;
  onChange: (value: string) => void;
  className?: string;
  invalid?: boolean;
  describedBy?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const caretRef = useRef<number | null>(null);
  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input || caretRef.current === null) return;
    let remaining = caretRef.current;
    let position = 0;
    while (position < input.value.length && remaining > 0) {
      if (input.value[position] !== ".") remaining -= 1;
      position += 1;
    }
    input.setSelectionRange(position, position);
    caretRef.current = null;
  }, [value]);

  return <>
    <input type="hidden" name="monto" value={value} />
    <input
      ref={inputRef}
      id="monto"
      type="text"
      inputMode="decimal"
      value={formatAmount(value)}
      onChange={(event) => {
        const input = event.currentTarget;
        const entered = input.value;
        const plain = entered.replace(/\./g, "");
        if (!/^\d*(?:,\d{0,2})?$/.test(plain) || plain.length > 18) return;
        const next = plain.replace(",", ".");
        if (next === value) return;
        caretRef.current = entered.slice(0, input.selectionStart ?? entered.length).replace(/\./g, "").length;
        onChange(next);
      }}
      onBlur={() => {
        if (value.endsWith(".")) onChange(value.slice(0, -1));
      }}
      className={className}
      placeholder="Ej.: 300.000"
      pattern="[0-9]+(?:[.][0-9]{3})*(?:,[0-9]{0,2})?"
      title="Ingresa un monto positivo. Usa coma para decimales."
      aria-invalid={invalid}
      aria-describedby={describedBy}
      required
    />
  </>;
}
