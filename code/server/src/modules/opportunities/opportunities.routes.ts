import { Router } from "express";
import { DataSource } from "typeorm";
import { asyncHandler, parseIdParam } from "../../shared/express";
import {
    createOpportunity,
    deleteOpportunity,
    findOpportunityOrFail,
    listOpportunities,
    updateOpportunity,
} from "./opportunities.service";

export const opportunitiesRouter = (dataSource: DataSource): Router => {
    const router = Router();

    router.get(
        "/",
        asyncHandler(async (_req, res) => {
            res.json(await listOpportunities(dataSource.manager));
        }),
    );

    router.get(
        "/:id",
        asyncHandler(async (req, res) => {
            res.json(await findOpportunityOrFail(dataSource.manager, parseIdParam(req.params.id)));
        }),
    );

    router.post(
        "/",
        asyncHandler(async (req, res) => {
            res.json(await createOpportunity(dataSource, req.body));
        }),
    );

    router.put(
        "/:id",
        asyncHandler(async (req, res) => {
            res.json(await updateOpportunity(dataSource, parseIdParam(req.params.id), req.body));
        }),
    );

    router.delete(
        "/:id",
        asyncHandler(async (req, res) => {
            res.json(await deleteOpportunity(dataSource, parseIdParam(req.params.id)));
        }),
    );

    return router;
};
