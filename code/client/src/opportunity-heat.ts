import type { Opportunity } from "./types";

export type OpportunityHeat = {
    label: "Won" | "Lost" | "Hot" | "Warm" | "Cold";
    /** Tailwind classes for the badge, kept next to the label so the two never drift apart. */
    className: string;
};

/**
 * How "hot" an opportunity is. A decided stage wins outright — a won deal is not
 * "cold" just because its stage carries a low likelihood — and everything still in
 * flight is banded by its stage's conversion likelihood.
 */
export const opportunityHeat = ({ stage }: Opportunity): OpportunityHeat => {
    if (stage.status === "won") return { label: "Won", className: "bg-green-100 text-green-800 border-green-300" };
    if (stage.status === "lost") return { label: "Lost", className: "bg-gray-100 text-gray-700 border-gray-300" };
    if (stage.conversionLikelihood >= 0.7) return { label: "Hot", className: "bg-red-100 text-red-800 border-red-300" };
    if (stage.conversionLikelihood >= 0.4) return { label: "Warm", className: "bg-amber-100 text-amber-800 border-amber-300" };
    return { label: "Cold", className: "bg-blue-100 text-blue-800 border-blue-300" };
};

/** The value we expect to book, preferring the server's figure over the local estimate. */
export const expectedValueOf = (opp: Opportunity) => opp.expectedValue ?? opp.value * opp.stage.conversionLikelihood;
