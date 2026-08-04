import { Router } from "express";
import { DataSource } from "typeorm";
import { asyncHandler } from "../../shared/express";
import { listSettings, upsertSetting } from "./settings.service";

export const settingsRouter = (dataSource: DataSource): Router => {
    const router = Router();

    router.get(
        "/",
        asyncHandler(async (_req, res) => {
            res.json(await listSettings(dataSource.manager));
        }),
    );

    router.put(
        "/:key",
        asyncHandler(async (req, res) => {
            res.json(await upsertSetting(dataSource, String(req.params.key), req.body?.value));
        }),
    );

    return router;
};
