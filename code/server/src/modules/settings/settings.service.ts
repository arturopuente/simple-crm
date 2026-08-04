import { appSettingInputSchema } from "@simple-crm/shared";
import { DataSource, EntityManager } from "typeorm";
import { AppSetting } from "../../entity/AppSetting";
import { HttpError } from "../../shared/http-error";
import { loadPricingSettings, PRICING_SETTING_KEYS } from "../../shared/pricing";
import { parseOrThrow } from "../../shared/validate";
import { recalculateAllStages } from "../stages/stages.service";

export const listSettings = (manager: EntityManager): Promise<AppSetting[]> => manager.find(AppSetting);

/**
 * Upserts a setting. When the setting feeds the expected-value formula (the won /
 * lost likelihoods) every opportunity and stage total is re-derived in the same
 * transaction, so the write and the pipeline it invalidates land together.
 */
export const upsertSetting = async (
    dataSource: DataSource,
    key: string,
    input: unknown,
): Promise<AppSetting> =>
    dataSource.transaction(async manager => {
        if (!key) throw HttpError.badRequest("key is required");
        const body = parseOrThrow(appSettingInputSchema, input);

        const setting = (await manager.findOne(AppSetting, { where: { key } })) ?? new AppSetting();
        setting.key = key;
        setting.value = body.value;
        await manager.save(setting);

        if (PRICING_SETTING_KEYS.includes(key)) {
            const settings = await loadPricingSettings(manager);
            await recalculateAllStages(manager, settings);
        }

        return setting;
    });
