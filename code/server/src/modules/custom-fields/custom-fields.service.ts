import { customFieldInputSchema } from "@simple-crm/shared";
import { DataSource, EntityManager } from "typeorm";
import { CustomField } from "../../entity/CustomField";
import { HttpError } from "../../shared/http-error";
import { parseOrThrow } from "../../shared/validate";

export const listCustomFields = (manager: EntityManager): Promise<CustomField[]> =>
    manager.find(CustomField, { order: { id: "ASC" } });

export const createCustomField = async (
    dataSource: DataSource,
    input: unknown,
): Promise<CustomField> => {
    const body = parseOrThrow(customFieldInputSchema, input);

    const existing = await dataSource.manager.findOne(CustomField, { where: { name: body.name } });
    if (existing) throw HttpError.badRequest("Field name already exists", { name: "Field name already exists" });

    const field = new CustomField();
    field.name = body.name;
    field.label = body.label;
    field.entity = body.entity;
    field.type = body.type;

    try {
        return await dataSource.manager.save(field);
    } catch {
        throw HttpError.badRequest("Field name already exists", { name: "Field name already exists" });
    }
};

export const deleteCustomField = async (
    dataSource: DataSource,
    id: number,
): Promise<{ success: true }> => {
    await dataSource.manager.delete(CustomField, id);
    return { success: true as const };
};
