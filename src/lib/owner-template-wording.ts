// Upgrade the common legacy owner phrase only when it contains an owner marker.
// Unrecognized legal text is left untouched for review in the template editor.
export function replaceLegacyOwnerWording(text: string) {
  return replaceOwnerDisplayWording(text.replace(
    /titular\s+de\s+la\s+c[eé]dula\s+de\s+identidad\s+(?:n\s*\.?\s*[º°o]\.?|nro\.?|n[uú]mero)\s*\{\{\s*(owner[12])\.identityNumber\s*\}\}(?:\s*,\s*expedida\s+en\s*\{\{\s*\1\.identityIssuedIn\s*\}\})?/giu,
    (_match, owner: string) => `{{${owner}.identityClause}}`,
  ));
}

// Replace the fixed designation used by older templates and the document label in communications.
const designationPattern = /quienes?\s+en\s+adelante\s+y\s+para\s+los\s+efectos\s+del\s+presente\s+contrato\s+se\s+denominar[aá]n?\s+[“"«]?\s*EL\s*\(\s*LOS\s*\)\s*PROPIETARIO\s*\(\s*S\s*\)\s*[”"»]?/giu;
const documentLabelPattern = /(Documento\s*:\s*\{\{\s*)((?:owner[12]\.)?)identityClause(\s*\}\})/giu;

export function replaceOwnerDisplayWording(text: string) {
  return text.replace(designationPattern, "{{ownerDesignation}}")
    .replace(documentLabelPattern, (_match, start: string, prefix: string, end: string) => `${start}${prefix}identityLabel${end}`);
}

// Word may split a phrase or marker across multiple text runs.
export function updateOwnerWordingInWordXml(xml: string) {
  return xml.replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g, (paragraph) => {
    const nodes = [...paragraph.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)];
    if (!nodes.length) return paragraph;
    const values = nodes.map((node) => node[1]);
    const starts: number[] = [];
    let offset = 0;
    for (const value of values) { starts.push(offset); offset += value.length; }
    const joined = values.join("");
    const legacy = /titular\s+de\s+la\s+c[eé]dula\s+de\s+identidad\s+(?:n\s*\.?\s*[º°o]\.?|nro\.?|n[uú]mero)\s*\{\{\s*(owner[12])\.identityNumber\s*\}\}(?:\s*,\s*expedida\s+en\s*\{\{\s*\1\.identityIssuedIn\s*\}\})?/giu;
    const edits: { start: number; end: number; replacement: string }[] = [];
    for (const match of joined.matchAll(legacy)) edits.push({ start: match.index!, end: match.index! + match[0].length, replacement: `{{${match[1]}.identityClause}}` });
    for (const match of joined.matchAll(designationPattern)) edits.push({ start: match.index!, end: match.index! + match[0].length, replacement: "{{ownerDesignation}}" });
    for (const match of joined.matchAll(documentLabelPattern)) edits.push({ start: match.index!, end: match.index! + match[0].length, replacement: `${match[1]}${match[2]}identityLabel${match[3]}` });
    if (!edits.length) return paragraph;
    for (const edit of edits.sort((a, b) => b.start - a.start)) {
      const first = starts.findIndex((pos, i) => pos <= edit.start && edit.start < pos + nodes[i][1].length);
      const last = starts.findIndex((pos, i) => pos < edit.end && edit.end <= pos + nodes[i][1].length);
      if (first < 0 || last < first) continue;
      if (first === last) values[first] = values[first].slice(0, edit.start - starts[first]) + edit.replacement + values[first].slice(edit.end - starts[first]);
      else {
        values[first] = values[first].slice(0, edit.start - starts[first]) + edit.replacement;
        for (let i = first + 1; i < last; i++) values[i] = "";
        values[last] = values[last].slice(edit.end - starts[last]);
      }
    }
    let index = 0;
    return paragraph.replace(/(<w:t(?:\s[^>]*)?>)[\s\S]*?(<\/w:t>)/g, (_match, open: string, close: string) => open + values[index++] + close);
  });
}
