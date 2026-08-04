import { AppDataSource } from "./data-source";
import { Lead } from "./entity/Lead";
import { CustomField } from "./entity/CustomField";
import { Stage } from "./entity/Stage";
import { Opportunity } from "./entity/Opportunity";
import { AppSetting } from "./entity/AppSetting";
import { recalculateAllStages } from "./modules/stages/stages.service";
import { expectedValueFor, loadPricingSettings, SETTING_KEYS } from "./shared/pricing";
import { DataSource } from "typeorm";

const firstNames = ["John", "Jane", "Bob", "Alice", "Charlie", "Diana", "Eve", "Frank", "Grace", "Henry", "Iris", "Jack", "Karen", "Leo", "Megan", "Nathan", "Olivia", "Peter", "Quinn", "Rachel"];
const lastNames = ["Smith", "Johnson", "Williams", "Brown", "Jones", "Garcia", "Miller", "Davis", "Rodriguez", "Martinez", "Wilson", "Anderson", "Taylor", "Thomas", "Moore", "Jackson", "Martin", "Lee", "Perez", "Thompson"];

const dealNames = ["Enterprise Deal", "Mid-Market Contract", "SMB Package", "Consulting Services", "Software License", "Support Plan", "Integration Project", "Custom Development"];
const industries = ["Healthcare", "Finance", "Retail", "Manufacturing", "Tech"];
const regionValues = ["NA", "EMEA", "APAC"];

const MONTHS_BACK = 12;
const MONTHS_FORWARD = 12;

/**
 * A date `months` from today, where a fractional month is a fraction of 30 days.
 * Built in UTC so it round-trips through the date-only columns unchanged.
 */
const monthsFromNow = (months: number) => {
    const date = new Date();
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCMonth(date.getUTCMonth() + Math.trunc(months));
    date.setUTCDate(date.getUTCDate() + Math.round((months % 1) * 30));
    return date;
};

const monthsBefore = (date: Date, months: number) => {
    const result = new Date(date);
    result.setUTCMonth(result.getUTCMonth() - months);
    return result;
};

/** Spread close dates evenly over the window instead of clustering them randomly. */
const closeDateForIndex = (index: number, total: number) =>
    monthsFromNow(-MONTHS_BACK + ((MONTHS_FORWARD + MONTHS_BACK) * index) / Math.max(total - 1, 1));

export async function seedDatabase({
    clearFirst = false,
    dataSource = AppDataSource,
}: { clearFirst?: boolean; dataSource?: DataSource } = {}) {
    const connection = dataSource;

    if (clearFirst) {
        await connection.manager.getRepository(Opportunity).createQueryBuilder().delete().execute();
        await connection.manager.getRepository(Lead).createQueryBuilder().delete().execute();
        await connection.manager.getRepository(Stage).createQueryBuilder().delete().execute();
        await connection.manager.getRepository(AppSetting).createQueryBuilder().delete().execute();
        await connection.manager.getRepository(CustomField).createQueryBuilder().delete().execute();
    } else {
        const existingStages = await connection.manager.getRepository(Stage).count();
        if (existingStages > 0) {
            console.log("Database already has data; skipping seed. Run `npm run seed` to reset.");
            return;
        }
    }

    const defaultSettings = [
        { key: SETTING_KEYS.wonStageLikelihood, value: "1.0" },
        { key: SETTING_KEYS.lostStageLikelihood, value: "0.0" },
        { key: SETTING_KEYS.minimumOpportunityValue, value: "1000" },
        { key: SETTING_KEYS.defaultStageConversionLikelihood, value: "0.5" },
    ];
    await connection.manager.getRepository(AppSetting).save(
        defaultSettings.map(s => Object.assign(new AppSetting(), s))
    );
    console.log(`✓ Created ${defaultSettings.length} app settings`);

    const customFieldsData = [
        { name: "industry", label: "Industry", entity: "lead", type: "text" },
        { name: "region", label: "Region", entity: "opportunity", type: "text" },
        { name: "headcount", label: "Headcount", entity: "opportunity", type: "number" },
    ];
    await connection.manager.getRepository(CustomField).save(
        customFieldsData.map(f => Object.assign(new CustomField(), f))
    );
    console.log(`✓ Created ${customFieldsData.length} custom fields`);

    const stagesData = [
        { name: "Cold Lead", status: "pending" as const, conversionLikelihood: 0.05, order: 1 },
        { name: "Warm Lead", status: "pending" as const, conversionLikelihood: 0.15, order: 2 },
        { name: "First Contact", status: "pending" as const, conversionLikelihood: 0.3, order: 3 },
        { name: "Completed Demo", status: "pending" as const, conversionLikelihood: 0.5, order: 4 },
        { name: "Negotiation", status: "pending" as const, conversionLikelihood: 0.7, order: 5 },
        { name: "Deal Signed", status: "won" as const, conversionLikelihood: 1.0, order: 6 },
        { name: "Ghosted Me", status: "lost" as const, conversionLikelihood: 0.0, order: 7 },
    ];

    const stages = await connection.manager.getRepository(Stage).save(
        stagesData.map(s => Object.assign(new Stage(), s))
    );

    console.log(`✓ Created ${stages.length} stages`);

    const leads: Lead[] = [];
    for (let i = 0; i < 20; i++) {
        const lead = new Lead();
        lead.firstName = firstNames[i % firstNames.length];
        lead.lastName = lastNames[i % lastNames.length];
        lead.age = Math.floor(Math.random() * 40) + 25;
        lead.phoneNumber = `555-${String(Math.floor(Math.random() * 10000)).padStart(4, "0")}`;
        lead.customFields = i % 3 === 0 ? {} : { industry: industries[i % industries.length] };
        leads.push(await connection.manager.getRepository(Lead).save(lead));
    }

    console.log(`✓ Created ${leads.length} leads`);

    // 3-4 opportunities per lead, one entry per opportunity we are about to create.
    const plannedOpportunities = leads.flatMap(lead =>
        Array.from({ length: Math.floor(Math.random() * 2) + 3 }, () => lead),
    );

    // Shuffled date slots, so the spread of close dates doesn't track lead order.
    const dateSlots = plannedOpportunities.map((_, index) => index);
    for (let i = dateSlots.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [dateSlots[i], dateSlots[j]] = [dateSlots[j], dateSlots[i]];
    }

    const pricing = await loadPricingSettings(connection.manager);

    let oppCount = 0;
    for (const lead of plannedOpportunities) {
        const opp = new Opportunity();
        opp.lead = lead;
        opp.stage = stages[Math.floor(Math.random() * stages.length)];
        opp.value = Math.floor(Math.random() * 95000) + 5000;
        opp.name = dealNames[Math.floor(Math.random() * dealNames.length)];

        // 1 in 5 opportunities has no close date yet.
        const closeDate =
            oppCount % 5 === 0
                ? null
                : closeDateForIndex(dateSlots[oppCount], plannedOpportunities.length);
        const leadTimeMonths = Math.floor(Math.random() * 6) + 1;
        opp.closeDate = closeDate;
        opp.startDate = closeDate
            ? monthsBefore(closeDate, leadTimeMonths)
            : monthsFromNow(-leadTimeMonths);

        opp.customFields = {
            region: regionValues[Math.floor(Math.random() * regionValues.length)],
            headcount: Math.floor(Math.random() * 500) + 10,
        };
        opp.expectedValue = expectedValueFor(opp.value, opp.stage, pricing);
        await connection.manager.getRepository(Opportunity).save(opp);
        oppCount++;
    }

    console.log(`✓ Created ${oppCount} opportunities`);

    await recalculateAllStages(connection.manager, pricing);

    console.log("✓ Seeding complete!");
}

if (require.main === module) {
    AppDataSource.initialize()
        .then(async () => {
            await seedDatabase({ clearFirst: true });
            await AppDataSource.destroy();
        })
        .catch(err => {
            console.error("Seed error:", err);
            process.exit(1);
        });
}
