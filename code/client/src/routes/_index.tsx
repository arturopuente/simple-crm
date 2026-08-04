import { Leads } from "../leads";
import { LeadForm } from "../lead-form";

export default function HomeRoute() {
    return (
        <>
            <Leads />
            <LeadForm mode="add" />
        </>
    );
}
