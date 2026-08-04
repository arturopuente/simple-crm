import { Router } from "express";
import { DataSource } from "typeorm";
import { asyncHandler } from "../../shared/express";
import { pipelineReport, summaryReport } from "./reports.service";

export const reportsRouter = (dataSource: DataSource): Router => {
    const router = Router();

    router.get(
        "/",
        asyncHandler(async (_req, res) => {
            res.json({
                reports: [
                    { name: "pipeline", path: "/reports/pipeline", description: "Value and expected value per stage" },
                    { name: "summary", path: "/reports/summary", description: "Pipeline health across the whole CRM" },
                ],
            });
        }),
    );

    router.get(
        "/pipeline",
        asyncHandler(async (_req, res) => {
            res.json(await pipelineReport(dataSource.manager));
        }),
    );

    router.get(
        "/summary",
        asyncHandler(async (_req, res) => {
            res.json(await summaryReport(dataSource.manager));
        }),
    );

    return router;
};
