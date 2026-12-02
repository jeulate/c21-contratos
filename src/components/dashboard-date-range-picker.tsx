"use client";

import { useEffect, useRef } from "react";
import type { Instance } from "flatpickr/dist/types/instance";
import flatpickr from "flatpickr";
import { Spanish } from "flatpickr/dist/l10n/es.js";

type DashboardDateRangePickerProps = {
  from: string;
  to: string;
  maxDate: string;
};

export function DashboardDateRangePicker({ from, to, maxDate }: DashboardDateRangePickerProps) {
  const dateInputRef = useRef<HTMLInputElement>(null);
  const fromInputRef = useRef<HTMLInputElement>(null);
  const toInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const dateInput = dateInputRef.current;
    if (!dateInput) return;

    const form = dateInput.closest("form");
    const picker = flatpickr(dateInput, {
      mode: "range",
      locale: Spanish,
      dateFormat: "d/m/Y",
      ariaDateFormat: "d/m/Y",
      defaultDate: [
        new Date(`${from}T12:00:00`),
        new Date(`${to}T12:00:00`),
      ],
      maxDate,
      monthSelectorType: "static",
      static: false,
      appendTo: document.body,
      animate: true,
      disableMobile: true,
      position: (instance, positionElement) => {
        const anchor = positionElement ?? instance.input;
        const bounds = anchor.getBoundingClientRect();
        const calendar = instance.calendarContainer;
        const calendarHeight = calendar.offsetHeight || 320;
        const calendarWidth = calendar.offsetWidth || 320;
        const pageX = window.scrollX;
        const pageY = window.scrollY;
        const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
        const desiredLeft = pageX + bounds.left;
        const safeTop = 124;
        const minLeft = pageX + 12;
        const maxLeft = Math.max(minLeft, pageX + viewportWidth - calendarWidth - 12);
        const left = Math.min(Math.max(desiredLeft, minLeft), maxLeft);
        const canFitBelow = bounds.bottom + calendarHeight + 20 <= window.innerHeight;
        const canFitAbove = bounds.top - calendarHeight - 8 >= safeTop;
        const showAbove = !canFitBelow && canFitAbove;
        const top = pageY + (showAbove ? bounds.top - calendarHeight - 8 : bounds.bottom + 8);

        calendar.classList.toggle("arrowTop", !showAbove);
        calendar.classList.toggle("arrowBottom", showAbove);
        calendar.classList.toggle("arrowRight", left < desiredLeft);
        calendar.classList.toggle("arrowLeft", left >= desiredLeft);
        calendar.classList.remove("arrowCenter");
        calendar.style.left = `${left}px`;
        calendar.style.right = "auto";
        calendar.style.top = `${top}px`;
      },
      onReady: (_dates, _dateString, instance) => {
        installMonthPicker(instance, maxDate);
      },
      onMonthChange: (_dates, _dateString, instance) => {
        updateMonthPicker(instance);
      },
      onYearChange: (_dates, _dateString, instance) => {
        updateMonthPicker(instance);
      },
      onChange: (dates, _dateString, instance) => {
        if (fromInputRef.current) {
          fromInputRef.current.value = dates[0] ? instance.formatDate(dates[0], "Y-m-d") : "";
        }
        if (toInputRef.current) {
          toInputRef.current.value = dates[1] ? instance.formatDate(dates[1], "Y-m-d") : "";
        }
        dateInput.setCustomValidity("");
      },
    });

    const validateRange = (event: Event) => {
      if (picker.selectedDates.length === 2) {
        dateInput.setCustomValidity("");
        return;
      }

      event.preventDefault();
      dateInput.setCustomValidity("Selecciona una fecha inicial y una fecha final.");
      dateInput.reportValidity();
      picker.open();
    };

    form?.addEventListener("submit", validateRange);
    return () => {
      form?.removeEventListener("submit", validateRange);
      picker.destroy();
    };
  }, [from, to, maxDate]);

  return (
    <>
      <div className="min-w-0">
        <label className="label" htmlFor="dashboard-date-range">Periodo</label>
        <div className="relative">
          <input
            ref={dateInputRef}
            id="dashboard-date-range"
            type="text"
            className="input h-[42px] w-full cursor-pointer pr-10"
            placeholder="Selecciona un rango de fechas"
            autoComplete="off"
            readOnly
            aria-label="Seleccionar rango de fechas"
          />
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gold-700 dark:text-gold-300">
            <path strokeLinecap="round" strokeLinejoin="round" d="M8 3v3m8-3v3M4 9h16M6 5h12a2 2 0 0 1 2 2v12H4V7a2 2 0 0 1 2-2Z" />
          </svg>
        </div>
      </div>
      <input ref={fromInputRef} type="hidden" name="from" defaultValue={from} />
      <input ref={toInputRef} type="hidden" name="to" defaultValue={to} />
    </>
  );
}

const monthNames = Spanish.months.longhand;

function parseLocalIsoDate(value: string) {
  const match = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(value);
  if (!match) return new Date(Number.NaN);
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
}

function updateMonthPicker(instance: Instance) {
  const picker = instance.calendarContainer.querySelector<HTMLElement>(".c21-month-picker");
  const trigger = picker?.querySelector<HTMLButtonElement>(".c21-month-picker-trigger");
  if (!picker || !trigger) return;

  const selectedMonth = instance.currentMonth;
  const maxDate = instance.calendarContainer.dataset.maxDate;
  const latestAllowedDate = parseLocalIsoDate(maxDate ?? "");
  trigger.querySelector("span")!.textContent = monthNames[selectedMonth];
  picker.querySelectorAll<HTMLButtonElement>("[data-month]").forEach((button) => {
    const month = Number(button.dataset.month);
    const selected = month === selectedMonth;
    const monthStart = new Date(instance.currentYear, month, 1, 12);
    button.setAttribute("aria-selected", String(selected));
    button.classList.toggle("is-selected", selected);
    button.disabled = monthStart > latestAllowedDate;
  });
}

function installMonthPicker(instance: Instance, maxDate: string) {
  instance.calendarContainer.dataset.maxDate = maxDate;
  const header = instance.calendarContainer.querySelector<HTMLElement>(".flatpickr-current-month");
  const monthLabel = header?.querySelector<HTMLElement>(".cur-month");
  const yearInput = header?.querySelector<HTMLElement>(".numInputWrapper");
  if (!header || !monthLabel || !yearInput || header.querySelector(".c21-month-picker")) return;

  monthLabel.hidden = true;
  const picker = document.createElement("div");
  picker.className = "c21-month-picker";

  const trigger = document.createElement("button");
  trigger.className = "c21-month-picker-trigger";
  trigger.type = "button";
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-label", "Seleccionar mes");
  trigger.innerHTML = `<span></span><svg aria-hidden="true" viewBox="0 0 20 20" fill="none"><path d="m5 7.5 5 5 5-5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

  const menu = document.createElement("div");
  menu.className = "c21-month-picker-menu";
  menu.setAttribute("role", "listbox");
  menu.setAttribute("aria-label", "Meses del año");
  menu.hidden = true;

  monthNames.forEach((month, index) => {
    const option = document.createElement("button");
    option.className = "c21-month-picker-option";
    option.type = "button";
    option.textContent = month;
    option.dataset.month = String(index);
    option.setAttribute("role", "option");
    option.addEventListener("click", () => {
      const start = new Date(instance.currentYear, index, 1, 12);
      const monthEnd = new Date(instance.currentYear, index + 1, 0, 12);
      const configuredMaxDate = instance.calendarContainer.dataset.maxDate;
      const latestAllowedDate = parseLocalIsoDate(configuredMaxDate ?? "");

      if (option.disabled || start > latestAllowedDate) return;

      const end = monthEnd > latestAllowedDate ? latestAllowedDate : monthEnd;
      instance.setDate([start, end], true);
      menu.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
      trigger.focus();
      instance.input.form?.requestSubmit();
    });
    menu.append(option);
  });

  trigger.addEventListener("click", () => {
    menu.hidden = !menu.hidden;
    trigger.setAttribute("aria-expanded", String(!menu.hidden));
  });
  trigger.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      menu.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
    }
  });

  picker.append(trigger, menu);
  header.insertBefore(picker, yearInput);
  updateMonthPicker(instance);
}
