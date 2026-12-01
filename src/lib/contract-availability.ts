import { redis } from "./redis";
import { TEMPLATE_CONTRACT_TYPES } from "./contract-types";

const enabledTypesKey = "contract-types:enabled";
const knownIds = new Set(TEMPLATE_CONTRACT_TYPES.map(({ id }) => id));
const defaultEnabledIds = TEMPLATE_CONTRACT_TYPES.map(({ id }) => id);

/** Cada oficina inicia ofreciendo únicamente los cuatro modelos de exclusividad. */
export async function getEnabledContractTypeIds(): Promise<string[]> {
  const stored = await redis.get<unknown>(enabledTypesKey);
  if (!Array.isArray(stored)) return [...defaultEnabledIds];
  const validIds = [...new Set(stored.filter((id): id is string => typeof id === "string" && knownIds.has(id)))];
  return validIds.length ? validIds : [...defaultEnabledIds];
}

export async function getEnabledContractTypes() {
  const enabledIds = new Set(await getEnabledContractTypeIds());
  return TEMPLATE_CONTRACT_TYPES.filter(({ id }) => enabledIds.has(id));
}

export async function setEnabledContractTypeIds(ids: string[]) {
  const uniqueIds = [...new Set(ids)];
  if (!uniqueIds.length) throw new Error("Debe quedar al menos un tipo de contrato habilitado.");
  if (uniqueIds.some((id) => !knownIds.has(id))) throw new Error("La lista contiene un tipo de contrato no válido.");
  await redis.set(enabledTypesKey, uniqueIds);
  return uniqueIds;
}
