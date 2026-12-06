"use client";

import { useFormState } from "react-dom";
import { FormEvent, KeyboardEvent, useRef, useState } from "react";
import { changeContractStateAction, FormState } from "@/app/actions";
import { SubmitButton } from "./submit-button";
import { STATES } from "@/lib/contract-types";

function serializeObservation(editor: HTMLElement): string {
  const serialize = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
    if (!(node instanceof HTMLElement)) return "";
    if (node.tagName === "BR") return "\n";
    if (node.tagName === "OL" || node.tagName === "UL") {
      const items = Array.from(node.children).filter((child) => child.tagName === "LI");
      return items.map((item, index) => {
        const marker = node.tagName === "OL" ? `${index + 1}. ` : "• ";
        return `${marker}${Array.from(item.childNodes).map(serialize).join("").trim()}`;
      }).join("\n");
    }
    const content = Array.from(node.childNodes).map(serialize).join("");
    return ["DIV", "P"].includes(node.tagName) ? `${content}\n` : content;
  };

  return Array.from(editor.childNodes).map(serialize).join("")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const toolbarActions = [
  { command: "bold", label: "Negrita", content: <span className="font-bold">B</span> },
  { command: "italic", label: "Cursiva", content: <span className="italic">I</span> },
  { command: "insertOrderedList", label: "Lista numerada", content: <ListIcon ordered /> },
  { command: "insertUnorderedList", label: "Lista con viñetas", content: <ListIcon /> },
] as const;

function ListIcon({ ordered = false }: { ordered?: boolean }) {
  return <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    {ordered ? <><path d="M8 5h9M8 10h9M8 15h9" /><path d="M3 4h1v3M3 9h1a1 1 0 0 1 0 2H3l2 2H3M3 16h2v2H3m2-2H3" /></> : <><path d="M8 5h9M8 10h9M8 15h9" /><circle cx="4" cy="5" r=".7" fill="currentColor" /><circle cx="4" cy="10" r=".7" fill="currentColor" /><circle cx="4" cy="15" r=".7" fill="currentColor" /></>}
  </svg>;
}

export function ContractStatePanel({ id, currentState, allowedStates }: { id: string; currentState: string; allowedStates: string[] }) {
  const [state, action] = useFormState<FormState, FormData>(changeContractStateAction.bind(null, id), {});
  const options = STATES.filter((item) => allowedStates.includes(item.id));
  const [nextState, setNextState] = useState<string>(options[0]?.id ?? "");
  const editorRef = useRef<HTMLDivElement>(null);
  const commentRef = useRef<HTMLInputElement>(null);
  const savedSelectionRef = useRef<Range | null>(null);
  const [editorError, setEditorError] = useState(false);
  if (!options.length) return <section className="panel p-5"><h2 className="text-sm font-semibold">Estado final</h2><p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">El estado {currentState} no tiene transiciones disponibles.</p></section>;

  function syncObservation() {
    const value = editorRef.current ? serializeObservation(editorRef.current) : "";
    if (commentRef.current) commentRef.current.value = value;
    setEditorError(value.trim().length > 0 && value.trim().length < 3);
  }

  function captureSelection() {
    const editor = editorRef.current;
    const selection = window.getSelection();
    if (editor && selection?.rangeCount && editor.contains(selection.anchorNode) && editor.contains(selection.focusNode)) {
      savedSelectionRef.current = selection.getRangeAt(0).cloneRange();
    }
  }

  function restoreSelection() {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    const savedSelection = savedSelectionRef.current;
    const selection = window.getSelection();
    if (savedSelection && selection && editor.contains(savedSelection.commonAncestorContainer)) {
      selection.removeAllRanges();
      selection.addRange(savedSelection);
    }
  }

  function placeCaretAtEnd(editor: HTMLDivElement, target: HTMLElement) {
    editor.focus();
    const range = document.createRange();
    range.selectNodeContents(target);
    range.collapse(false);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    savedSelectionRef.current = range.cloneRange();
  }

  function applyListFormatting(command: "insertOrderedList" | "insertUnorderedList") {
    const editor = editorRef.current;
    if (!editor) return;

    const targetTag = command === "insertOrderedList" ? "OL" : "UL";
    const range = savedSelectionRef.current;
    if (!range || !editor.contains(range.commonAncestorContainer)) return;

    const directChild = (node: Node | null): HTMLElement | null => {
      let current = node instanceof HTMLElement ? node : node?.parentElement ?? null;
      while (current && current.parentElement !== editor) current = current.parentElement;
      return current?.parentElement === editor ? current : null;
    };

    const blocks = Array.from(editor.children) as HTMLElement[];
    const selectedCandidates = range.collapsed
      ? [directChild(range.startContainer)]
      : blocks.filter((block) => {
          try { return range.intersectsNode(block); } catch { return false; }
        });
    let selectedBlocks = selectedCandidates.filter((block): block is HTMLElement => Boolean(block));
    if (!selectedBlocks.length && blocks.length) selectedBlocks = [blocks[Math.min(range.startOffset, blocks.length - 1)]];
    if (!selectedBlocks.length) {
      const paragraph = document.createElement("div");
      paragraph.appendChild(document.createElement("br"));
      editor.appendChild(paragraph);
      selectedBlocks = [paragraph];
    }

    const selected = new Set(selectedBlocks);
    const toggleOff = selectedBlocks.every((block) => block.tagName === targetTag);
    const replacementNodes: Node[] = [];
    let lastCaretTarget: HTMLElement | null = null;
    let index = 0;

    while (index < blocks.length) {
      const block = blocks[index];
      if (!selected.has(block)) {
        replacementNodes.push(block);
        index += 1;
        continue;
      }

      if (block.tagName === "OL" || block.tagName === "UL") {
        const list = toggleOff ? null : document.createElement(targetTag.toLowerCase());
        if (list) list.className = targetTag === "OL" ? "list-inside list-decimal pl-5" : "list-inside list-disc pl-5";
        const items = Array.from(block.children).filter((child): child is HTMLLIElement => child.tagName === "LI");
        if (toggleOff) {
          items.forEach((item) => {
            const paragraph = document.createElement("div");
            while (item.firstChild) paragraph.appendChild(item.firstChild);
            replacementNodes.push(paragraph);
            lastCaretTarget = paragraph;
          });
        } else if (list) {
          items.forEach((item) => list.appendChild(item));
          replacementNodes.push(list);
          lastCaretTarget = list.lastElementChild as HTMLElement | null;
        }
        index += 1;
        continue;
      }

      const list = document.createElement(targetTag.toLowerCase());
      list.className = targetTag === "OL" ? "list-inside list-decimal pl-5" : "list-inside list-disc pl-5";
      while (index < blocks.length) {
        const nextBlock = blocks[index];
        if (!nextBlock || !selected.has(nextBlock) || ["OL", "UL"].includes(nextBlock.tagName)) break;
        const item = document.createElement("li");
        while (nextBlock.firstChild) item.appendChild(nextBlock.firstChild);
        list.appendChild(item);
        lastCaretTarget = item;
        index += 1;
      }
      replacementNodes.push(list);
    }

    editor.replaceChildren(...replacementNodes);
    if (lastCaretTarget) placeCaretAtEnd(editor, lastCaretTarget);

    syncObservation();
  }

  function applyFormatting(command: string) {
    if (command === "insertOrderedList" || command === "insertUnorderedList") {
      applyListFormatting(command);
      return;
    }
    restoreSelection();
    document.execCommand(command, false);
    syncObservation();
    captureSelection();
  }

  function submitReview(event: FormEvent<HTMLFormElement>) {
    if (nextState !== "observado") return;
    syncObservation();
    const value = commentRef.current?.value.trim() ?? "";
    if (value.length < 3) {
      event.preventDefault();
      setEditorError(true);
      editorRef.current?.focus();
    }
  }

  function handleEditorKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "b") {
      event.preventDefault();
      applyFormatting("bold");
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "i") {
      event.preventDefault();
      applyFormatting("italic");
    }
  }

  return (
    <form action={action} onSubmit={submitReview} className="panel space-y-4 p-5 sm:p-6">
      <div>
        <h2 className="text-sm font-semibold text-ink dark:text-white">Revisión legal</h2>
        <p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Los cambios de estado quedan registrados en el historial del contrato.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="estado">Cambiar estado a</label>
          <select id="estado" name="estado" className="input" value={nextState} onChange={(event) => setNextState(event.target.value)}>
            {options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
          </select>
        </div>
        {nextState === "observado" ? <div className="sm:col-span-2">
          <label className="label" htmlFor="comentario-editor">Observación para el asesor</label>
          <input ref={commentRef} id="comentario" name="comentario" type="hidden" />
          <div className="overflow-hidden rounded-xl border border-stone-300 bg-white focus-within:border-gold-600 focus-within:ring-2 focus-within:ring-gold-600/20 dark:border-carbon-700 dark:bg-carbon-950">
            <div role="toolbar" aria-label="Formato de la observación" className="flex flex-wrap items-center gap-1 border-b border-stone-200 bg-stone-50 p-2 dark:border-carbon-800 dark:bg-carbon-900">
              {toolbarActions.map((item) => <button key={item.command} type="button" aria-label={item.label} title={item.label} className="inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-sm text-ink-soft transition hover:bg-stone-200 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-600 dark:text-carbon-200 dark:hover:bg-carbon-800 dark:hover:text-white" onMouseDown={(event) => { captureSelection(); event.preventDefault(); }} onClick={() => applyFormatting(item.command)}>{item.content}</button>)}
              <span className="mx-1 h-5 border-l border-stone-300 dark:border-carbon-700" aria-hidden="true" />
              <span className="px-1 text-xs text-ink-mute dark:text-carbon-400">Usa listas para separar cada punto</span>
            </div>
            <div ref={editorRef} id="comentario-editor" role="textbox" aria-label="Observación para el asesor" aria-multiline="true" aria-invalid={editorError} aria-describedby={editorError ? "comentario-error" : "comentario-ayuda"} contentEditable suppressContentEditableWarning onInput={() => { syncObservation(); captureSelection(); }} onKeyDown={handleEditorKeyDown} data-placeholder="Describe qué debe corregir el asesor. Puedes numerar los puntos o usar viñetas." className="rich-observation-editor min-h-36 px-3 py-3 text-sm text-ink outline-none dark:text-white" />
          </div>
          {editorError ? <p id="comentario-error" role="alert" className="mt-1 text-xs text-red-700 dark:text-red-300">La observación debe tener al menos 3 caracteres.</p> : <p id="comentario-ayuda" className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Selecciona texto para aplicarle formato. Puedes usar Ctrl+B y Ctrl+I.</p>}
        </div> : <div>
          <label className="label" htmlFor="comentario">Motivo del cambio</label>
          <input id="comentario" name="comentario" className="input" minLength={3} required placeholder="Ej.: documentación revisada" />
        </div>}
      </div>
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm text-emerald-700">{state.ok}</p>}
      <SubmitButton>Guardar revisión</SubmitButton>
    </form>
  );
}
