import { DataSource, EntityManager } from "typeorm";
import { Lead } from "../../entity/Lead";
import { Opportunity } from "../../entity/Opportunity";
import { HttpError } from "../../shared/http-error";

export interface LeadInput {
    firstName?: string;
    lastName?: string;
    age?: number;
    phoneNumber?: string;
    customFields?: Record<string, string>;
}

export const listLeads = (manager: EntityManager): Promise<Lead[]> =>
    manager.find(Lead, { order: { id: "ASC" } });

export const findLeadOrFail = async (manager: EntityManager, id: number): Promise<Lead> => {
    const lead = await manager.findOne(Lead, { where: { id } });
    if (!lead) throw HttpError.notFound(`Lead ${id} not found`);
    return lead;
};

export const createLead = async (dataSource: DataSource, input: LeadInput): Promise<Lead> => {
    if (!input.firstName || !input.lastName) {
        throw HttpError.badRequest("firstName and lastName are required");
    }

    const lead = new Lead();
    lead.firstName = input.firstName;
    lead.lastName = input.lastName;
    lead.age = Number(input.age ?? 0);
    lead.phoneNumber = input.phoneNumber ?? "";
    lead.customFields = input.customFields ?? {};
    return dataSource.manager.save(lead);
};

export const updateLead = async (dataSource: DataSource, id: number, input: LeadInput): Promise<Lead> =>
    dataSource.transaction(async manager => {
        const lead = await findLeadOrFail(manager, id);

        if (input.firstName !== undefined) lead.firstName = input.firstName;
        if (input.lastName !== undefined) lead.lastName = input.lastName;
        if (input.age !== undefined) lead.age = Number(input.age);
        if (input.phoneNumber !== undefined) lead.phoneNumber = input.phoneNumber;
        if (input.customFields !== undefined) lead.customFields = input.customFields;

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
