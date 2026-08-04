import express, { Express } from "express";
import { DataSource } from "typeorm";
import { customFieldsRouter } from "./modules/custom-fields/custom-fields.routes";
import { leadsRouter } from "./modules/leads/leads.routes";
import { opportunitiesRouter } from "./modules/opportunities/opportunities.routes";
import { reportsRouter } from "./modules/reports/reports.routes";
import { pipelineReport } from "./modules/reports/reports.service";
import { settingsRouter } from "./modules/settings/settings.routes";
import { stagesRouter } from "./modules/stages/stages.routes";
import { asyncHandler, errorHandler } from "./shared/express";

/**
 * Builds the API around a DataSource. Taking the DataSource as an argument keeps
 * the app testable against a throwaway in-memory database.
 */
export const createApp = (dataSource: DataSource): Express => {
    const app = express();
    app.use(express.json());

    app.use("/settings", settingsRouter(dataSource));
    app.use("/custom-fields", customFieldsRouter(dataSource));
    app.use("/leads", leadsRouter(dataSource));
    app.use("/stages", stagesRouter(dataSource));
    app.use("/opportunities", opportunitiesRouter(dataSource));
    app.use("/reports", reportsRouter(dataSource));

    // Kept for the existing client, which predates /reports.
    app.get(
        "/pipeline",
        asyncHandler(async (_req, res) => {
            res.json(await pipelineReport(dataSource.manager));
        }),
    );

    app.use(errorHandler);
    return app;
};
