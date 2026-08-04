import { leadInputSchema } from "@simple-crm/shared";
import { DataSource, EntityManager } from "typeorm";
import { Lead } from "../../entity/Lead";
import { Opportunity } from "../../entity/Opportunity";
import { HttpError } from "../../shared/http-error";
import { parseOrThrow } from "../../shared/validate";

/** Every field optional: an update patches only what it is given. */
const leadUpdateSchema = leadInputSchema.partial();

export const listLeads = (manager: EntityManager): Promise<Lead[]> =>
    manager.find(Lead, { order: { id: "ASC" } });

export const findLeadOrFail = async (manager: EntityManager, id: number): Promise<Lead> => {
    const lead = await manager.findOne(Lead, { where: { id } });
    if (!lead) throw HttpError.notFound(`Lead ${id} not found`);
    return lead;
};

export const createLead = async (dataSource: DataSource, input: unknown): Promise<Lead> => {
    const body = parseOrThrow(leadInputSchema, input);

    const lead = new Lead();
    lead.firstName = body.firstName;
    lead.lastName = body.lastName;
    lead.age = body.age;
    lead.phoneNumber = body.phoneNumber;
    lead.customFields = body.customFields;
    return dataSource.manager.save(lead);
};

export const updateLead = async (dataSource: DataSource, id: number, input: unknown): Promise<Lead> =>
    dataSource.transaction(async manager => {
        const body = parseOrThrow(leadUpdateSchema, input);
        const lead = await findLeadOrFail(manager, id);

        if (body.firstName !== undefined) lead.firstName = body.firstName;
        if (body.lastName !== undefined) lead.lastName = body.lastName;
        if (body.age !== undefined) lead.age = body.age;
        if (body.phoneNumber !== undefined) lead.phoneNumber = body.phoneNumber;
        if (body.customFields !== undefined) lead.customFields = body.customFields;

        return manager.save(lead);
    });

/**
 * Deleting a lead is refused while it still has opportunities — removing it would
 * leave rows pointing at a lead that no longer exists.
 */
export const deleteLead = async (dataSource: DataSource, id: number): Promise<{ success: true }> =>
    dataSource.transaction(async manager => {
        const lead = await findLeadOrFail(manager, id);
        const opportunityCount = await manager.count(Opportunity, { where: { lead: { id: lead.id } } });
        if (opportunityCount > 0) {
            throw HttpError.conflict(
                `Lead ${id} still has ${opportunityCount} opportunit${opportunityCount === 1 ? "y" : "ies"}. ` +
                    `Delete them first.`,
            );
        }
        await manager.remove(lead);
        return { success: true as const };
    });
