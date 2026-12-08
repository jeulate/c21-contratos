/** Applies the same title and signature alignment used by the print preview. */
export function preparePdfContractAlignment(contract?: HTMLElement | null) {
  const target = contract ?? document.querySelector<HTMLElement>(".c21-print-document");
  if (!target) return;

  const normalizedText = (element: HTMLElement) => (element.innerText || element.textContent || "").replace(/\s+/g, " ").trim();
  const textBlocks = Array.from(target.querySelectorAll<HTMLElement>(
    "h1,h2,h3,h4,h5,h6,p,li,td,th,blockquote,div",
  )).filter((element) => {
    if (element.tagName !== "DIV") return true;
    const containsTextBlock = element.querySelector("h1,h2,h3,h4,h5,h6,p,li,td,th,blockquote");
    const hasDirectText = Array.from(element.childNodes).some(
      (node) => node.nodeType === Node.TEXT_NODE && Boolean(node.textContent?.trim()),
    );
    return !containsTextBlock || hasDirectText;
  });

  const title = textBlocks.find((element) =>
    /^CONTRATO\b/i.test(normalizedText(element)) && normalizedText(element).length < 180,
  );
  title?.classList.add("c21-pdf-contract-title");

  const explicitSignatureBlocks = target.querySelectorAll<HTMLElement>(
    ".c21-contract-signatures,[data-c21-signatures]",
  );
  explicitSignatureBlocks.forEach((element) => element.classList.add("c21-pdf-signature-block"));

  const hasExplicitSignatures = explicitSignatureBlocks.length > 0;
  if (!hasExplicitSignatures) {
    const isRoleLabel = (element: HTMLElement) =>
      /^(?:EL|LA)\s+(?:PROPIETARIO|PROPIETARIA|ASESOR|ASESORA)\s*[:.-]?\s*_*$/i.test(normalizedText(element));
    const roleLabels = textBlocks.filter(isRoleLabel);
    const signatureStart = roleLabels.at(0);

    if (signatureStart) {
      const signatureIndex = textBlocks.indexOf(signatureStart);
      for (const element of textBlocks.slice(signatureIndex)) {
        element.classList.add("c21-pdf-signature-block");
      }
      const dateBlock = textBlocks.slice(0, signatureIndex).reverse().find((element) =>
        /\b\d{1,2}\s+de\s+[a-záéíóú]+\s+de\s+\d{4}\b/i.test(normalizedText(element)),
      );
      dateBlock?.classList.add("c21-pdf-signature-block");

      const isSignatureRule = (element: HTMLElement) => {
        const text = normalizedText(element);
        if (/^[_\u2014\u2013\-\s]{3,}$/.test(text) || element.querySelector("hr")) return true;
        const elements = [element, ...Array.from(element.querySelectorAll<HTMLElement>("*"))];
        return elements.some((candidate) => {
          const style = candidate.ownerDocument.defaultView?.getComputedStyle(candidate);
          return Boolean(style && style.borderBottomStyle !== "none" && Number.parseFloat(style.borderBottomWidth) > 0);
        });
      };

      for (const label of roleLabels) {
        const labelRow = label.closest("tr");
        const table = label.closest("table");
        if (labelRow && table) {
          const rows = Array.from(table.querySelectorAll("tr"));
          const labelRowIndex = rows.indexOf(labelRow);
          const ruleRow = rows.slice(labelRowIndex + 1, labelRowIndex + 4).find((row) => {
            const cells = Array.from(row.querySelectorAll<HTMLElement>("td,th"));
            const hasRule = cells.some(isSignatureRule);
            return hasRule && cells.length > 0 && cells.every((cell) => !normalizedText(cell) || isSignatureRule(cell));
          });
          const rowParent = labelRow.parentElement;
          if (ruleRow && rowParent && rowParent === ruleRow.parentElement) {
            ruleRow.classList.add("c21-pdf-signature-block");
            rowParent.insertBefore(ruleRow, labelRow);
          }
          continue;
        }

        const labelParent = label.parentElement;
        const followingRule = labelParent && Array.from(labelParent.children)
          .slice(Array.from(labelParent.children).indexOf(label) + 1)
          .find((element): element is HTMLElement => isSignatureRule(element as HTMLElement));
        if (labelParent && followingRule) labelParent.insertBefore(followingRule, label);
      }
    }
  }
}
