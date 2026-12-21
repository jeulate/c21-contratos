"use client";

import { useEffect, useRef } from "react";
import flatpickr from "flatpickr";
import { Spanish } from "flatpickr/dist/l10n/es.js";

type DashboardDateRangePickerProps = {
  from: string;
  to: string;
  allowEmpty?: boolean;
};

export function DashboardDateRangePicker({ from, to, allowEmpty = false }: DashboardDateRangePickerProps) {
  const dateInputRef = useRef<HTMLInputElement>(null);
  const fromInputRef = useRef<HTMLInputElement>(null);
  const toInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const monthNavigationCleanup: (() => void)[] = [];
    const dateInput = dateInputRef.current;
    if (!dateInput) return;

    const form = dateInput.closest("form");
    const picker = flatpickr(dateInput, {
      mode: "range",
      locale: Spanish,
      dateFormat: "d/m/Y",
      ariaDateFormat: "d/m/Y",
      defaultDate: [
        ...(from ? [new Date(`${from}T12:00:00`)] : []),
        ...(to ? [new Date(`${to}T12:00:00`)] : []),
      ],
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
        if (to) instance.jumpToDate(new Date(`${to}T12:00:00`));

        const monthControls = [
          { selector: ".flatpickr-prev-month", delta: -1, label: "Mes anterior" },
          { selector: ".flatpickr-next-month", delta: 1, label: "Mes siguiente" },
        ];

        for (const control of monthControls) {
          const button = instance.calendarContainer.querySelector<HTMLElement>(control.selector);
          if (!button) continue;

          button.setAttribute("role", "button");
          button.setAttribute("tabindex", "0");
          button.setAttribute("aria-label", control.label);

          const changeMonth = (event: Event) => {
            event.preventDefault();
            event.stopPropagation();
            instance.changeMonth(control.delta);
          };
          const changeMonthByKeyboard = (event: KeyboardEvent) => {
            if (event.key !== "Enter" && event.key !== " ") return;
            changeMonth(event);
          };

          button.addEventListener("click", changeMonth);
          button.addEventListener("keydown", changeMonthByKeyboard);
          monthNavigationCleanup.push(() => {
            button.removeEventListener("click", changeMonth);
            button.removeEventListener("keydown", changeMonthByKeyboard);
          });
        }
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
      if (picker.selectedDates.length === 2 || (allowEmpty && picker.selectedDates.length === 0)) {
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
      monthNavigationCleanup.forEach((cleanup) => cleanup());
      picker.destroy();
    };
  }, [from, to, allowEmpty]);

  return (
    <>
      <div className="w-full min-w-0 sm:max-w-[360px]">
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
