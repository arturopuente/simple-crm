import { EntityManager } from "typeorm";
import { AppSetting } from "../entity/AppSetting";
import { Stage } from "../entity/Stage";

export const SETTING_KEYS = {
    wonStageLikelihood: "wonStageLikelihood",
    lostStageLikelihood: "lostStageLikelihood",
    minimumOpportunityValue: "minimumOpportunityValue",
    defaultStageConversionLikelihood: "defaultStageConversionLikelihood",
} as const;

/**
 * Settings that feed the expected-value formula. Changing any of them invalidates
 * every derived `Opportunity.expectedValue` and `Stage.expectedValue` in the pipeline.
 */
export const PRICING_SETTING_KEYS: string[] = [
    SETTING_KEYS.wonStageLikelihood,
    SETTING_KEYS.lostStageLikelihood,
];

export interface PricingSettings {
    wonLikelihood: number;
    lostLikelihood: number;
    minimumOpportunityValue: number;
    defaultStageConversionLikelihood: number;
}

export const DEFAULT_PRICING: PricingSettings = {
    wonLikelihood: 1,
    lostLikelihood: 0,
    minimumOpportunityValue: 0,
    defaultStageConversionLikelihood: 0.5,
};

const toNumber = (raw: string | undefined, fallback: number): number => {
    const parsed = parseFloat(raw ?? "");
    return Number.isFinite(parsed) ? parsed : fallback;
};

export const loadPricingSettings = async (manager: EntityManager): Promise<PricingSettings> => {
    const settings = await manager.find(AppSetting);
    const valueOf = (key: string) => settings.find(s => s.key === key)?.value;

    return {
        wonLikelihood: toNumber(valueOf(SETTING_KEYS.wonStageLikelihood), DEFAULT_PRICING.wonLikelihood),
        lostLikelihood: toNumber(valueOf(SETTING_KEYS.lostStageLikelihood), DEFAULT_PRICING.lostLikelihood),
        minimumOpportunityValue: toNumber(
            valueOf(SETTING_KEYS.minimumOpportunityValue),
            DEFAULT_PRICING.minimumOpportunityValue,
        ),
        defaultStageConversionLikelihood: toNumber(
            valueOf(SETTING_KEYS.defaultStageConversionLikelihood),
            DEFAULT_PRICING.defaultStageConversionLikelihood,
        ),
    };
};

/**
 * Won and lost stages take their likelihood from settings; everything else uses
 * the stage's own conversion percentage. Single source of truth for the rule —
 * it used to be copy-pasted into every opportunity handler.
 */
export const likelihoodForStage = (stage: Stage, settings: PricingSettings): number => {
    if (stage.status === "won") return settings.wonLikelihood;
    if (stage.status === "lost") return settings.lostLikelihood;
    return stage.conversionLikelihood;
};

export const expectedValueFor = (value: number, stage: Stage, settings: PricingSettings): number =>
    value * likelihoodForStage(stage, settings);
