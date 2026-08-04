import { describe, expect, it } from "vitest";
import { expectedValueOf, opportunityHeat } from "./opportunity-heat";
import type { Opportunity, Stage } from "./types";

const makeStage = (attrs: Partial<Stage> = {}): Stage => ({
    id: 1,
    name: "Stage",
    status: "pending",
    conversionLikelihood: 0.5,
    order: 1,
    expectedValue: 0,
    ...attrs,
});

const makeOpportunity = (attrs: Partial<Opportunity> = {}): Opportunity => ({
    id: 1,
    lead: { id: 1, firstName: "Test", lastName: "Lead", age: 40, phoneNumber: "555-0000", customFields: {} },
    stage: makeStage(),
    value: 10000,
    expectedValue: undefined,
    name: "Deal",
    startDate: null,
    closeDate: null,
    customFields: {},
    ...attrs,
});

describe("opportunityHeat", () => {
    it("bands a pending opportunity by its stage likelihood", () => {
        const heatAt = (conversionLikelihood: number) =>
            opportunityHeat(makeOpportunity({ stage: makeStage({ conversionLikelihood }) })).label;

        expect(heatAt(1)).toBe("Hot");
        expect(heatAt(0.5)).toBe("Warm");
        expect(heatAt(0)).toBe("Cold");
    });

    // The bands are inclusive at the bottom, so a stage sitting exactly on a
    // threshold is the case a refactor is most likely to move by one band.
    it.each([
        [0.71, "Hot"],
        [0.7, "Hot"],
        [0.69, "Warm"],
        [0.41, "Warm"],
        [0.4, "Warm"],
        [0.39, "Cold"],
    ])("labels likelihood %s as %s", (conversionLikelihood, expected) => {
        const opportunity = makeOpportunity({ stage: makeStage({ conversionLikelihood }) });
        expect(opportunityHeat(opportunity).label).toBe(expected);
    });

    it("lets a decided stage win over its likelihood", () => {
        // A won deal parked in a low-likelihood stage is still won, not "Cold" —
        // and a lost one is not "Hot" just because the stage was optimistic.
        const won = makeOpportunity({ stage: makeStage({ status: "won", conversionLikelihood: 0 }) });
        const lost = makeOpportunity({ stage: makeStage({ status: "lost", conversionLikelihood: 1 }) });

        expect(opportunityHeat(won).label).toBe("Won");
        expect(opportunityHeat(lost).label).toBe("Lost");
    });

    it("gives every band its own badge styling", () => {
        const labels = [
            opportunityHeat(makeOpportunity({ stage: makeStage({ status: "won" }) })),
            opportunityHeat(makeOpportunity({ stage: makeStage({ status: "lost" }) })),
            opportunityHeat(makeOpportunity({ stage: makeStage({ conversionLikelihood: 0.9 }) })),
            opportunityHeat(makeOpportunity({ stage: makeStage({ conversionLikelihood: 0.5 }) })),
            opportunityHeat(makeOpportunity({ stage: makeStage({ conversionLikelihood: 0.1 }) })),
        ];

        expect(labels.map(heat => heat.label)).toEqual(["Won", "Lost", "Hot", "Warm", "Cold"]);
        expect(new Set(labels.map(heat => heat.className)).size).toBe(5);
    });
});

describe("expectedValueOf", () => {
    it("prefers the server's figure over the local estimate", () => {
        const opportunity = makeOpportunity({
            value: 10000,
            expectedValue: 4200,
            stage: makeStage({ conversionLikelihood: 0.5 }),
        });

        expect(expectedValueOf(opportunity)).toBe(4200);
    });

    it("falls back to value x likelihood when the server sent none", () => {
        const opportunity = makeOpportunity({
            value: 10000,
            expectedValue: undefined,
            stage: makeStage({ conversionLikelihood: 0.25 }),
        });

        expect(expectedValueOf(opportunity)).toBe(2500);
    });

    it("keeps a server-sent zero instead of recomputing it", () => {
        // A lost opportunity is legitimately worth 0. `??` handles this where a
        // truthiness check would silently re-price it off the stage likelihood.
        const opportunity = makeOpportunity({
            value: 10000,
            expectedValue: 0,
            stage: makeStage({ conversionLikelihood: 0.8 }),
        });

        expect(expectedValueOf(opportunity)).toBe(0);
    });
});
