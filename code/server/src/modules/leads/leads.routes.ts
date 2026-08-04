import { Router } from "express";
import { DataSource } from "typeorm";
import { asyncHandler, parseIdParam } from "../../shared/express";
import { createLead, deleteLead, findLeadOrFail, listLeads, updateLead } from "./leads.service";

export const leadsRouter = (dataSource: DataSource): Router => {
    const router = Router();

    router.get(
        "/",
        asyncHandler(async (_req, res) => {
            res.json(await listLeads(dataSource.manager));
        }),
    );

    router.get(
        "/:id",
        asyncHandler(async (req, res) => {
            res.json(await findLeadOrFail(dataSource.manager, parseIdParam(req.params.id)));
        }),
    );

    router.post(
        "/",
        asyncHandler(async (req, res) => {
            res.json(await createLead(dataSource, req.body));
        }),
    );

    router.put(
        "/:id",
        asyncHandler(async (req, res) => {
            res.json(await updateLead(dataSource, parseIdParam(req.params.id), req.body));
        }),
    );

    router.delete(
        "/:id",
        asyncHandler(async (req, res) => {
            res.json(await deleteLead(dataSource, parseIdParam(req.params.id)));
        }),
    );

    return router;
};
