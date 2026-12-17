// Upgrade the common legacy owner phrase only when it contains an owner marker.
// Unrecognized legal text is left untouched for review in the template editor.
export function replaceLegacyOwnerWording(text: string) {
  return text.replace(
    /titular\s+de\s+la\s+c[eé]dula\s+de\s+identidad\s+(?:n\s*\.?\s*[º°o]\.?|nro\.?|n[uú]mero)\s*\{\{\s*(owner[12])\.identityNumber\s*\}\}(?:\s*,\s*expedida\s+en\s*\{\{\s*\1\.identityIssuedIn\s*\}\})?/giu,
    (_match, owner: string) => `{{${owner}.identityClause}}`,
  );
}

// Word can split one marker or phrase across several text runs.
export function updateOwnerWordingInWordXml(xml: string) {
  return xml.replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g, (paragraph) => {
    const nodes = [...paragraph.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)];
    if (!nodes.length) return paragraph;
    const values = nodes.map((node) => node[1]);
    const starts: number[] = [];
    let offset = 0;
    for (const value of values) { starts.push(offset); offset += value.length; }
    const joined = values.join("");
    const matches = [...joined.matchAll(/titular\s+de\s+la\s+c[eé]dula\s+de\s+identidad\s+(?:n\s*\.?\s*[º°o]\.?|nro\.?|n[uú]mero)\s*\{\{\s*(owner[12])\.identityNumber\s*\}\}(?:\s*,\s*expedida\s+en\s*\{\{\s*\1\.identityIssuedIn\s*\}\})?/giu)];
    if (!matches.length) return paragraph;
    for (const match of matches.reverse()) {
      const start = match.index!;
      const end = start + match[0].length;
      const first = starts.findIndex((pos, i) => pos <= start && start < pos + nodes[i][1].length);
      const last = starts.findIndex((pos, i) => pos < end && end <= pos + nodes[i][1].length);
      if (first < 0 || last < first) continue;
      const replacement = `{{${match[1]}.identityClause}}`;
      if (first === last) {
        values[first] = values[first].slice(0, start - starts[first]) + replacement + values[first].slice(end - starts[first]);
      } else {
        values[first] = values[first].slice(0, start - starts[first]) + replacement;
        for (let i = first + 1; i < last; i++) values[i] = "";
        values[last] = values[last].slice(end - starts[last]);
      }
    }
    let index = 0;
    return paragraph.replace(/(<w:t(?:\s[^>]*)?>)[\s\S]*?(<\/w:t>)/g, (_match, open: string, close: string) => open + values[index++] + close);
  });
}
