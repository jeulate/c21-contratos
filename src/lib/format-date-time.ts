/** Formatea fechas ISO de auditoría con la zona horaria oficial de Bolivia. */
export function formatBoliviaDateTime(value: string | number | Date) {
  const date = value instanceof Date ? value : new Date(value);
  return date.toLocaleString("es-BO", {
    timeZone: "America/La_Paz",
  });
}
