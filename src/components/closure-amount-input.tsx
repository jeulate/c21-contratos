"use client";

import { useState } from "react";

function formatAmount(value: string) {
  if (!value || !/^\d+(?:\.\d*)?$/.test(value)) return "";
  const [whole, fraction = ""] = value.split(".");
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "," + fraction.padEnd(2, "0").slice(0, 2);
}

function parsePastedAmount(text: string) {
  const raw = text.trim().replace(/\s/g, "");
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(raw)) {
    return raw.replace(/\./g, "").replace(",", ".");
  }
  if (/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(raw)) {
    return raw.replace(/,/g, "");
  }
  return null;
}

export function ClosureAmountInput({ value, onChange }: {
  value: string;
  onChange: (value: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  return <input
    className="input"
    type="text"
    inputMode="decimal"
    autoComplete="off"
    placeholder="0,00"
    value={draft ?? formatAmount(value)}
    onFocus={() => setDraft(value.replace(".", ","))}
    onBlur={() => setDraft(null)}
    onChange={(event) => {
      const next = event.target.value;
      if (!/^\d*(?:[.,]\d{0,2})?$/.test(next)) return;
      setDraft(next);
      onChange(next.replace(",", "."));
    }}
    onPaste={(event) => {
      const parsed = parsePastedAmount(event.clipboardData.getData("text"));
      if (parsed === null) return;
      event.preventDefault();
      setDraft(parsed.replace(".", ","));
      onChange(parsed);
    }}
  />;
}
