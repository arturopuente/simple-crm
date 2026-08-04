import { useState } from "react";
import { Leads } from "../leads";
import { LeadForm } from "../lead-form";
import { buttonPrimary } from "../ui";

export default function HomeRoute() {
    const [isAdding, setIsAdding] = useState(false);

    return (
        <>
            <Leads />
            {isAdding ? (
                <LeadForm mode="add" onCancel={() => setIsAdding(false)} />
            ) : (
                <button onClick={() => setIsAdding(true)} className={buttonPrimary}>
                    Add Lead
                </button>
            )}
        </>
    );
}
