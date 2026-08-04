import { Router } from "express";
import { DataSource } from "typeorm";
import { asyncHandler, parseIdParam } from "../../shared/express";
import { createStage, deleteStage, findStageOrFail, listStages, updateStage } from "./stages.service";

export const stagesRouter = (dataSource: DataSource): Router => {
    const router = Router();

    router.get(
        "/",
        asyncHandler(async (_req, res) => {
            res.json(await listStages(dataSource.manager));
        }),
    );

    router.get(
        "/:id",
        asyncHandler(async (req, res) => {
            res.json(await findStageOrFail(dataSource.manager, parseIdParam(req.params.id)));
        }),
    );

    router.post(
        "/",
        asyncHandler(async (req, res) => {
            res.json(await createStage(dataSource, req.body));
        }),
    );

    router.put(
        "/:id",
        asyncHandler(async (req, res) => {
            res.json(await updateStage(dataSource, parseIdParam(req.params.id), req.body));
        }),
    );

    router.delete(
        "/:id",
        asyncHandler(async (req, res) => {
            const reassignTo = req.query.reassignToStageId ?? req.body?.reassignToStageId;
            res.json(
                await deleteStage(dataSource, parseIdParam(req.params.id), {
                    reassignToStageId:
                        reassignTo === undefined
                            ? undefined
                            : parseIdParam(String(reassignTo), "reassignToStageId"),
                }),
            );
        }),
    );

    return router;
};
