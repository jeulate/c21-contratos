import type { Contract } from "./contracts";
import { STATES, TEMPLATE_CONTRACT_TYPES } from "./contract-types";

export type ContractListFilters = { q?: string; tipo?: string; estado?: string; from?: string; to?: string };

function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validContractListPeriod(from = "", to = "") {
  return (!from && !to) || (isDate(from) && isDate(to) && from <= to);
}

export function contractListParams(filters: ContractListFilters) {
  const params = new URLSearchParams();
  for (const key of ["q", "tipo", "estado", "from", "to"] as const) {
    const value = filters[key]?.trim();
    if (value) params.set(key, value);
  }
  return params;
}

export function selectContractList(contracts: Contract[], filters: ContractListFilters) {
  const q = filters.q?.trim().toLowerCase();
  const tipo = TEMPLATE_CONTRACT_TYPES.some((type) => type.id === filters.tipo) ? filters.tipo : "";
  const estado = STATES.some((state) => state.id === filters.estado) ? filters.estado : "";
  return contracts.filter((contract) =>
    (!tipo || contract.tipo === tipo) &&
    (!estado || contract.estado === estado) &&
    (!filters.from || contract.fecha >= filters.from) &&
    (!filters.to || contract.fecha <= filters.to) &&
    (!q || [contract.cliente, contract.propiedad, contract.id, contract.asesorNombre].some((value) => value.toLowerCase().includes(q))),
  );
}
