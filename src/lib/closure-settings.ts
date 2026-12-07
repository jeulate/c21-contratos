import { redis } from "@/lib/redis";

export type ClosureCategory = {
  id: string;
  name: string;
  advisorPercent: number;
  teamOfficePercent: number;
  teamLeaderPercent: number;
  active: boolean;
};

export type ClosureGroup = {
  id: string;
  name: string;
  type: "TEAM" | "TRIPLE_21";
  active: boolean;
  leaderUsername?: string;
};

export type ClosureOfficeSettings = {
  nationalOfficePercent: number | null;
  categories: ClosureCategory[];
  groups: ClosureGroup[];
  commissionAccount?: {
    bank: string;
    account: string;
    holder: string;
    taxId: string;
  };
  updatedAt?: string;
  updatedBy?: string;
};

const key = "closures:settings";

export async function getClosureSettings(): Promise<ClosureOfficeSettings> {
  return await redis.get<ClosureOfficeSettings>(key) ?? {
    nationalOfficePercent: 8,
    categories: [],
    groups: [],
    commissionAccount: undefined,
  };
}

export async function saveClosureSettings(settings: ClosureOfficeSettings, by: string) {
  const saved = { ...settings, updatedAt: new Date().toISOString(), updatedBy: by };
  await redis.set(key, saved);
  return saved;
}

export function isClosureSetupComplete(settings: ClosureOfficeSettings) {
  return settings.nationalOfficePercent !== null &&
    Number.isFinite(settings.nationalOfficePercent) &&
    settings.categories.some((category) => category.active) &&
    settings.categories.filter((category) => category.active).every((category) =>
      Number.isFinite(category.advisorPercent) && category.advisorPercent >= 0 && category.advisorPercent <= 100 &&
      Number.isFinite(category.teamOfficePercent) && category.teamOfficePercent >= 0 && category.teamOfficePercent <= 100 &&
      Number.isFinite(category.teamLeaderPercent) && category.teamLeaderPercent >= 0 && category.teamLeaderPercent <= 100 &&
      category.teamOfficePercent + category.teamLeaderPercent <= 100,
    );
}
