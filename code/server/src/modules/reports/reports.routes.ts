import { Router } from "express";
import { DataSource } from "typeorm";
import { asyncHandler } from "../../shared/express";
import { monthlyReport, pipelineReport, statusReport, summaryReport } from "./reports.service";

export const reportsRouter = (dataSource: DataSource): Router => {
    const router = Router();

    router.get(
        "/",
        asyncHandler(async (req, res) => {
            // `?status=` turns the index into a filtered slice of opportunities;
            // without it the route stays the listing of available reports.
            if (req.query.status !== undefined) {
                res.json(await statusReport(dataSource.manager, req.query));
                return;
            }

            res.json({
                reports: [
                    { name: "pipeline", path: "/reports/pipeline", description: "Value and expected value per stage" },
                    { name: "summary", path: "/reports/summary", description: "Pipeline health across the whole CRM" },
                    {
                        name: "monthly",
                        path: "/reports/monthly",
                        description: "Value and expected value per calendar month of close date",
                    },
                    {
                        name: "status",
                        path: "/reports?status=undated",
                        description: "Opportunities that are undated, past their close date, or closed",
                    },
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

    router.get(
        "/monthly",
        asyncHandler(async (req, res) => {
            res.json(await monthlyReport(dataSource.manager, req.query));
        }),
    );

    return router;
};
