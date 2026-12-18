import type { Closure, ClosureType } from "@/lib/closures";
import type { ClosureCategory } from "@/lib/closure-settings";

export type ClosureCommission = {
  commissionBasePercent: number;
  commissionBaseAmount: number;
  commissionAmount: number;
  nationalOfficePercent: number;
  localOfficePercent: number;
  nationalOfficePayment: number;
  localOfficePayment: number;
  advisorCategoryPercent: number;
  advisorPayment: number;
  calculationType: "INDIVIDUAL" | "TEAM";
  teamOfficePercent: number;
  teamLeaderPercent: number;
  teamLeaderPayment: number;
};

const round2 = (amount: number) => Math.round((amount + Number.EPSILON) * 100) / 100;

export function calculateClosureCommission({ amount, transactionType, sameAdvisor, nationalPercent, category, isTeam }: {
  amount: number;
  transactionType: ClosureType;
  sameAdvisor: boolean;
  nationalPercent: number;
  category: ClosureCategory;
  isTeam: boolean;
}): ClosureCommission {
  const commissionBasePercent = transactionType === "ALQUILER" ? (sameAdvisor ? 100 : 50) : (sameAdvisor ? 4 : 2);
  const commissionBaseAmount = round2(amount * commissionBasePercent / 100);
  if (isTeam) {
    const teamOfficePayment = round2(commissionBaseAmount * category.teamOfficePercent / 100);
    const teamLeaderPayment = round2(commissionBaseAmount * category.teamLeaderPercent / 100);
    return {
      commissionBasePercent, commissionBaseAmount,
      commissionAmount: round2(teamOfficePayment + teamLeaderPayment),
      nationalOfficePercent: 0, localOfficePercent: category.teamOfficePercent,
      nationalOfficePayment: 0, localOfficePayment: teamOfficePayment,
      advisorCategoryPercent: category.advisorPercent,
      advisorPayment: round2(commissionBaseAmount - teamOfficePayment - teamLeaderPayment),
      calculationType: "TEAM", teamOfficePercent: category.teamOfficePercent,
      teamLeaderPercent: category.teamLeaderPercent, teamLeaderPayment,
    };
  }
  const nationalOfficePayment = round2(commissionBaseAmount * nationalPercent / 100);
  const afterNational = round2(commissionBaseAmount - nationalOfficePayment);
  const localOfficePercent = round2(100 - category.advisorPercent);
  const localOfficePayment = round2(afterNational * localOfficePercent / 100);
  return {
    commissionBasePercent, commissionBaseAmount,
    commissionAmount: round2(nationalOfficePayment + localOfficePayment),
    nationalOfficePercent: nationalPercent, localOfficePercent,
    nationalOfficePayment, localOfficePayment,
    advisorCategoryPercent: category.advisorPercent,
    advisorPayment: round2(afterNational * category.advisorPercent / 100),
    calculationType: "INDIVIDUAL", teamOfficePercent: 0,
    teamLeaderPercent: 0, teamLeaderPayment: 0,
  };
}

export function totalApprovedAdvisorCommissions(closures: readonly Pick<Closure, "status" | "transactionCurrency" | "exchangeRate" | "advisorPayment">[]) {
  const totals = { BOB: 0, USD: 0 };
  for (const closure of closures) {
    if (closure.status !== "verificado") continue;
    // Earlier records only kept the exchange rate. BOB declarations used 1.
    const currency = closure.transactionCurrency ?? (closure.exchangeRate > 0 && closure.exchangeRate !== 1 ? "USD" : "BOB");
    const amount = currency === "USD" ? closure.advisorPayment / closure.exchangeRate : closure.advisorPayment;
    if (Number.isFinite(amount)) totals[currency] += Math.round(round2(amount) * 100);
  }
  return { BOB: totals.BOB / 100, USD: totals.USD / 100 };
}
