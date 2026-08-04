import { DataSource, EntityManager } from "typeorm";
import { CustomField } from "../../entity/CustomField";
import { HttpError } from "../../shared/http-error";

export interface CustomFieldInput {
    name?: string;
    label?: string;
    entity?: string;
    type?: string;
}

export const listCustomFields = (manager: EntityManager): Promise<CustomField[]> =>
    manager.find(CustomField, { order: { id: "ASC" } });

export const createCustomField = async (
    dataSource: DataSource,
    input: CustomFieldInput,
): Promise<CustomField> => {
    if (!input.name || !input.label) throw HttpError.badRequest("name and label are required");

    const existing = await dataSource.manager.findOne(CustomField, { where: { name: input.name } });
    if (existing) throw HttpError.badRequest("Field name already exists");

    const field = new CustomField();
    field.name = input.name;
    field.label = input.label;
    if (input.entity) field.entity = input.entity;
    if (input.type) field.type = input.type;

    try {
        return await dataSource.manager.save(field);
    } catch {
        throw HttpError.badRequest("Field name already exists");
    }
};

export const deleteCustomField = async (
    dataSource: DataSource,
    id: number,
): Promise<{ success: true }> => {
    await dataSource.manager.delete(CustomField, id);
    return { success: true as const };
};
