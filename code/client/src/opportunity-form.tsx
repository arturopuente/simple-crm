import { Opportunity } from "./types";

export const OpportunityForm: React.FC<{ opportunity: Opportunity }> = ({ opportunity }) => {
    return <div>Editing {opportunity.name}</div>
};
