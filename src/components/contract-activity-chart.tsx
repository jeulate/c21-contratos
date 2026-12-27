"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { CONTRACT_ACTIVITY_SERIES, type ContractActivityKey, type ContractActivityPoint } from "@/lib/contract-activity";

const height = 300;
const top = 18;
const bottom = 260;
const left = 44;
const right = 18;

function smoothPath(points: { x: number; y: number }[]) {
  if (!points.length) return "";
  const slopes = points.slice(1).map((point, index) => (point.y - points[index].y) / (point.x - points[index].x));
  const tangents = points.map((_, index) => {
    if (index === 0) return slopes[0] ?? 0;
    if (index === points.length - 1) return slopes[index - 1] ?? 0;
    const before = slopes[index - 1], after = slopes[index];
    return before * after <= 0 ? 0 : 2 * before * after / (before + after);
  });
  let path = "M " + points[0].x + " " + points[0].y;
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1], b = points[index], dx = (b.x - a.x) / 3;
    path += " C " + (a.x + dx) + " " + (a.y + tangents[index - 1] * dx) + " " +
      (b.x - dx) + " " + (b.y - tangents[index] * dx) + " " + b.x + " " + b.y;
  }
  return path;
}

export function ContractActivityChart({ data, rangeLabel }: { data: ContractActivityPoint[]; rangeLabel: string }) {
  const chart = useRef<HTMLDivElement>(null);
  const id = useId().replace(/:/g, "");
  const [width, setWidth] = useState(960);
  const [active, setActive] = useState<number | null>(null);
  const [hidden, setHidden] = useState<ContractActivityKey[]>([]);
  useEffect(() => {
    const container = chart.current;
    if (!container) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(160, Math.round(entry.contentRect.width))));
    observer.observe(container);
    return () => observer.disconnect();
  }, []);
  const series = CONTRACT_ACTIVITY_SERIES.filter((item) => !hidden.includes(item.key));
  const max = Math.max(1, ...data.flatMap((point) => series.map(({ key }) => point[key])));
  const power = 10 ** Math.floor(Math.log10(max / 4));
  const step = Math.max(1, [1, 2, 5, 10].find((value) => value * power >= max / 4)! * power);
  const ceiling = Math.ceil(max / step) * step;
  const guides = Array.from({ length: Math.round(ceiling / step) + 1 }, (_, index) => index * step);
  const x = (index: number) => data.length <= 1 ? width / 2 : left + index * (width - left - right) / (data.length - 1);
  const y = (value: number) => bottom - value / ceiling * (bottom - top);
  const interval = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(width / 75))));
  const selected = active === null ? undefined : data[active];
  const hasData = data.some((point) => series.some(({ key }) => point[key] > 0));

  function pointAtPointer(event: PointerEvent<SVGRectElement>) {
    const rect = event.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const offset = (event.clientX - rect.left) / rect.width * width;
    setActive(Math.max(0, Math.min(data.length - 1, Math.round((offset - left) / (width - left - right) * (data.length - 1)))));
  }

  function moveWithKeyboard(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") { setActive(null); return; }
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    if (event.key === "Home") setActive(0);
    else if (event.key === "End") setActive(data.length - 1);
    else setActive(Math.max(0, Math.min(data.length - 1, (active ?? 0) + (event.key === "ArrowLeft" ? -1 : 1))));
  }

  return (
    <section aria-label="Actividad de contratos" className="panel min-w-0 p-5 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink dark:text-white">Actividad de contratos</h2>
          <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">{rangeLabel} · creación y cambios de estado</p>
        </div>
      </header>
      <div aria-label="Series del gráfico" className="mt-4 flex flex-wrap gap-2">
        {CONTRACT_ACTIVITY_SERIES.map((item) => (
          <button key={item.key} type="button" aria-pressed={!hidden.includes(item.key)}
            onClick={() => setHidden((current) => current.includes(item.key) ? current.filter((key) => key !== item.key) : [...current, item.key])}
            style={{ "--activity-color": item.color, "--activity-dark-color": item.darkColor } as React.CSSProperties}
            className={"inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition " + (hidden.includes(item.key)
              ? "border-transparent text-ink-mute opacity-50 dark:text-carbon-400"
              : "border-stone-200 bg-stone-50 text-ink-soft dark:border-carbon-700 dark:bg-carbon-800 dark:text-carbon-100")}>
            <span className="size-2.5 rounded-full bg-[var(--activity-color)] dark:bg-[var(--activity-dark-color)]" />
            {item.label}
          </button>
        ))}
      </div>
      <div ref={chart} tabIndex={0} role="group" aria-label="Detalle del gráfico. Usa las flechas izquierda y derecha para recorrer los periodos."
        onKeyDown={moveWithKeyboard} onBlur={() => setActive(null)} className="relative mt-5 min-w-0 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-600">
        <svg viewBox={"0 0 " + width + " " + height} role="img" aria-labelledby={id + "-title"} className="block h-[300px] w-full">
          <title id={id + "-title"}>Contratos creados, aprobados, anulados, observados y en revisión</title>
          <desc>Actividad por fecha en la zona horaria de Bolivia. Un contrato puede aparecer en varias series.</desc>
          <defs>
            {CONTRACT_ACTIVITY_SERIES.map(({ key, color, darkColor }) => (
              <linearGradient key={key} id={id + "-" + key} x1="0" x2="0" y1="0" y2="1"
                style={{ "--activity-color": color, "--activity-dark-color": darkColor } as React.CSSProperties} className="text-[var(--activity-color)] dark:text-[var(--activity-dark-color)]">
                <stop offset="0%" stopColor="currentColor" stopOpacity=".22" />
                <stop offset="100%" stopColor="currentColor" stopOpacity=".01" />
              </linearGradient>
            ))}
          </defs>
          {guides.map((value) => (
            <g key={value}>
              <line x1={left} x2={width - right} y1={y(value)} y2={y(value)} stroke="currentColor" className="text-stone-200 dark:text-carbon-700" strokeDasharray="3 5" />
              <text x={left - 10} y={y(value) + 4} textAnchor="end" className="fill-ink-mute text-[11px] dark:fill-carbon-300">{value}</text>
            </g>
          ))}
          {series.map((item, index) => {
            const points = data.map((point, i) => ({ x: x(i), y: y(point[item.key]) }));
            const path = smoothPath(points);
            return (
              <g key={item.key} style={{ "--activity-color": item.color, "--activity-dark-color": item.darkColor } as React.CSSProperties}
                className="text-[var(--activity-color)] dark:text-[var(--activity-dark-color)]">
                <path d={path + " L " + x(data.length - 1) + " " + bottom + " L " + x(0) + " " + bottom + " Z"} fill={"url(#" + id + "-" + item.key + ")"} />
                <path d={path} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={index > 1 ? "5 4" : undefined} />
                {selected && active !== null && <circle cx={x(active)} cy={y(selected[item.key])} r="4" fill="currentColor" />}
              </g>
            );
          })}
          {data.map((point, index) => (index % interval === 0 || index === data.length - 1) && (
            <text key={point.date} x={x(index)} y={285} textAnchor={index === 0 ? "start" : index === data.length - 1 ? "end" : "middle"}
              className="fill-ink-mute text-[11px] dark:fill-carbon-300">{point.label}</text>
          ))}
          {active !== null && <line x1={x(active)} x2={x(active)} y1={top} y2={bottom} stroke="currentColor" className="text-ink-mute dark:text-carbon-300" strokeDasharray="3 4" />}
          <rect x={left} y={top} width={width - left - right} height={bottom - top} fill="transparent"
            onPointerMove={pointAtPointer} onPointerDown={pointAtPointer} onPointerLeave={(event) => { if (event.pointerType !== "touch") setActive(null); }} />
        </svg>
        {!hasData && <p className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-ink-mute dark:text-carbon-300">{series.length ? "Sin actividad en este periodo." : "Selecciona una serie para ver los datos."}</p>}
        {selected && active !== null && series.length > 0 && (
          <div role="tooltip" className="pointer-events-none absolute top-2 z-10 w-48 max-w-full rounded-xl border border-stone-200 bg-white p-3 text-xs shadow-lg dark:border-carbon-700 dark:bg-carbon-900"
            style={{ left: Math.max(0, Math.min(width - 192, x(active) - 96)) }}>
            <p className="mb-2 font-semibold text-ink dark:text-white">{selected.label}</p>
            {series.map((item) => <p key={item.key} className="flex justify-between gap-4 py-0.5 text-ink-soft dark:text-carbon-200"><span>{item.label}</span><strong className="tabular-nums">{selected[item.key]}</strong></p>)}
          </div>
        )}
      </div>
    </section>
  );
}
