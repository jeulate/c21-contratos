const paths = {
  view: "M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  notify: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4",
  upload: "M12 16V4m-4 4 4-4 4 4M4 16v4h16v-4",
  check: "m5 12 4 4L19 6",
};

export function ContractActionIcon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4 shrink-0"><path d={paths[name]} /></svg>;
}

export const contractActionClass = "btn-ghost inline-grid size-9 place-items-center rounded-lg p-0";
