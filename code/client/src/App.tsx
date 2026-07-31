import { useState } from "react";
import { AddLead } from "./add-lead";
import { Leads } from "./leads";
import { Pipeline } from "./pipeline";
import { ManageFields } from "./manage-fields";
import { ManageStages } from "./manage-stages";
import { ManageSettings } from "./manage-settings";
import { MonthlyReport } from "./reports/monthly"

type Page = "home" | "pipeline" | "monthly-report" | "settings";

export const App: React.FC = () => {
    const [currentPage, setCurrentPage] = useState<Page>("home");
    const [shouldRefreshOpportunities, setShouldRefreshOpportunities] = useState(0);

    const handleFieldsChanged = () => {
        setShouldRefreshOpportunities(prev => prev + 1);
    };

    const navClass = "px-4 py-2 rounded font-medium transition";
    const activeNavClass = "bg-blue-500 text-white";
    const inactiveNavClass = "bg-gray-200 text-gray-700 hover:bg-gray-300";

    return (
        <div className="p-4 space-y-8">
            <div className="flex justify-between items-center">
                <h1 className="text-xl font-bold">SimpleCRM</h1>
                <div className="flex gap-2">
                    <button onClick={() => setCurrentPage("home")} className={`${navClass} ${currentPage === "home" ? activeNavClass : inactiveNavClass}`}>
                        Home
                    </button>
                    <button onClick={() => setCurrentPage("pipeline")} className={`${navClass} ${currentPage === "pipeline" ? activeNavClass : inactiveNavClass}`}>
                        Pipeline
                    </button>
                    <button onClick={() => setCurrentPage("monthly-report")} className={`${navClass} ${currentPage === "monthly-report" ? activeNavClass : inactiveNavClass}`}>
                        Monthly Report
                    </button>
                    <button onClick={() => setCurrentPage("settings")} className={`${navClass} ${currentPage === "settings" ? activeNavClass : inactiveNavClass}`}>
                        Settings
                    </button>
                </div>
            </div>

            {currentPage === "home" && (
                <>
                    <Leads shouldRefreshOpportunities={shouldRefreshOpportunities} />
                    <AddLead shouldRefreshOpportunities={shouldRefreshOpportunities} />
                </>
            )}

            {currentPage === "pipeline" && <Pipeline />}

            {currentPage === "monthly-report" && <MonthlyReport />}

            {currentPage === "settings" && (
                <>
                    <ManageFields onFieldsChanged={handleFieldsChanged} />
                    <ManageStages />
                    <ManageSettings />
                </>
            )}
        </div>
    );
};

export default App;
