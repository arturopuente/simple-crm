import { Router } from "express";
import { DataSource } from "typeorm";
import { asyncHandler, parseIdParam } from "../../shared/express";
import { createCustomField, deleteCustomField, listCustomFields } from "./custom-fields.service";

export const customFieldsRouter = (dataSource: DataSource): Router => {
    const router = Router();

    router.get(
        "/",
        asyncHandler(async (_req, res) => {
            res.json(await listCustomFields(dataSource.manager));
        }),
    );

    router.post(
        "/",
        asyncHandler(async (req, res) => {
            res.json(await createCustomField(dataSource, req.body));
        }),
    );

    router.delete(
        "/:id",
        asyncHandler(async (req, res) => {
            res.json(await deleteCustomField(dataSource, parseIdParam(req.params.id)));
        }),
    );

    return router;
};
