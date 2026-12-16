// The portal may return an unrounded decimal (for example 75431.034482759).
// Treat a single separator followed by three digits as a thousands separator
// only when the leading group has one to three digits.
export function parseClosurePropertyPrice(value?: string): number | null {
  if (!value || /-/.test(value)) return null;
  const raw = value.replace(/[^\d.,]/g, "");
  if (!/^\d[\d.,]*$/.test(raw)) return null;
  const separators = [...raw.matchAll(/[.,]/g)];
  let normalized = raw;
  if (separators.length) {
    const last = separators[separators.length - 1].index!;
    const groups = raw.split(/[.,]/);
    const sameSeparator = separators.every((entry) => entry[0] === separators[0][0]);
    const grouped = sameSeparator && groups[0].length <= 3 &&
      groups.slice(1).every((group) => group.length === 3);
    normalized = grouped ? groups.join("") :
      raw.slice(0, last).replace(/[.,]/g, "") + "." + raw.slice(last + 1);
  }
  const amount = Number(normalized);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const rounded = Math.round((amount + Number.EPSILON) * 100) / 100;
  return rounded > 0 ? rounded : null;
}

export function closurePropertyPriceValue(value?: string): string {
  const amount = parseClosurePropertyPrice(value);
  return amount === null ? "" : String(amount);
}

export function formatClosurePropertyPrice(value?: string): string {
  const amount = parseClosurePropertyPrice(value);
  if (amount === null) return "No informado";
  const [integer, fraction] = amount.toFixed(2).split(".");
  return integer.replace(/\B(?=(\d{3})+(?!\d))/g, ".") +
    (fraction === "00" ? "" : "," + fraction);
}
