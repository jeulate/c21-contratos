import { redis } from "./redis";

export const CONTRACT_COMMISSION_TYPES = [
  { id: "exclusiva-venta", label: "Exclusiva de venta" },
  { id: "exclusiva-alquiler", label: "Exclusiva de alquiler" },
  { id: "exclusiva-anticretico", label: "Exclusiva de anticrético" },
  { id: "exclusiva-rural", label: "Exclusiva rural" },
] as const;

export type ContractCommissionType = (typeof CONTRACT_COMMISSION_TYPES)[number]["id"];
export type ContractCommissionSettings = Record<ContractCommissionType, number>;

const commissionSettingsKey = "contract-commission-settings";

export const DEFAULT_CONTRACT_COMMISSION_SETTINGS: ContractCommissionSettings = {
  "exclusiva-venta": 4,
  "exclusiva-alquiler": 100,
  "exclusiva-anticretico": 4,
  "exclusiva-rural": 4,
};

function isCommission(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100;
}

export async function getContractCommissionSettings(): Promise<ContractCommissionSettings> {
  const stored = await redis.get<unknown>(commissionSettingsKey);
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) return { ...DEFAULT_CONTRACT_COMMISSION_SETTINGS };
  const values = stored as Record<string, unknown>;
  return Object.fromEntries(CONTRACT_COMMISSION_TYPES.map(({ id }) => [
    id,
    isCommission(values[id]) ? values[id] : DEFAULT_CONTRACT_COMMISSION_SETTINGS[id],
  ])) as ContractCommissionSettings;
}

export async function getContractCommissionForType(type: string, fallback: number): Promise<number> {
  if (!CONTRACT_COMMISSION_TYPES.some((item) => item.id === type)) return fallback;
  const settings = await getContractCommissionSettings();
  return settings[type as ContractCommissionType];
}

export async function setContractCommissionSettings(settings: ContractCommissionSettings): Promise<void> {
  for (const { id } of CONTRACT_COMMISSION_TYPES) {
    if (!isCommission(settings[id])) throw new Error("Cada comisión debe ser un porcentaje entre 0 y 100.");
  }
  await redis.set(commissionSettingsKey, settings);
}
