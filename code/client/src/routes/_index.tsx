import { useState } from "react";
import { Leads } from "../leads";
import { LeadForm } from "../lead-form";

export default function HomeRoute() {
    const [leadsRefresh, setLeadsRefresh] = useState(0);

    return (
        <>
            <Leads refreshTrigger={leadsRefresh} />
            <LeadForm mode="add" onSaved={() => setLeadsRefresh(prev => prev + 1)} />
        </>
    );
}
