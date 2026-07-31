import {  useState } from "react";
import {Opportunity} from "../types.ts";

export const MonthlyReport: React.FC = () => {
    const [opportunities, setOpportunities] = useState<Opportunity[]>([]);

    return (
        <div className="w-full">
            <h2 className="text-xl font-bold">Monthly Report</h2>
            <div className="space-y-4 mt-4">
                <MonthSection month={"August 2026"} />
                <MonthSection month={"September 2026"} />
                <MonthSection month={"October 2026"} />
                <MonthSection month={"December 2026"} />
                <MonthSection month={"January 2027"} />
                <MonthSection month={"February 2027"} />
                <OtherSection label={"Undated Opportunities"} />
                <OtherSection label={"Past Opportunities"} />
                <OtherSection label={"Closed Opportunities"} />
            </div>
        </div>
    );
};

const MonthSection : React.FC<{ month: string; }> = ({ month })=> {
    return <div className="border border-slate-400 rounded-md p-4">
        <h3 className="text-xl">{month}</h3>
        <div className="text-lg space-x-2 flex">
            <div>
                Total Opportunities: <strong>9</strong>
            </div>
            <div>
                Expected Value: <strong>$2,607,450.00</strong>
            </div>
        </div>
        <table className="mt-2 table-auto w-full border-collapse border border-gray-300">
            <thead>
            <tr className="bg-gray-100">
                <th className="border p-2 text-left"></th>
                <th className="border p-2 text-left">Name</th>
                <th className="border p-2 text-left">Stage</th>
                <th className="border p-2 text-right">Value</th>
                <th className="border p-2 text-right">Expected Value</th>
                <th className="border p-2 text-left">Close Date</th>
                <th className="border p-2 text-left">Options</th>
            </tr>
            </thead>
            <tbody>
            <tr className="odd:bg-white even:bg-gray-50">
                <td className="border p-2 bg-sky-200"></td>
                <td className="border p-2">Opportunity 1</td>
                <td className="border p-2">Cold Lead</td>
                <td className="border p-2 text-right">$204,204.00</td>
                <td className="border p-2 text-right">$123,405.00</td>
                <td className="border p-2 text-right">20-08-2026</td>
                <td className="border p-2">
                    <button className="mx-2 bg-blue-500 text-white rounded-md py-1 px-2 cursor-pointer">
                        View
                    </button>
                </td>
            </tr>
            <tr className="odd:bg-white even:bg-gray-50">
                <td className="border p-2 bg-teal-200"></td>
                <td className="border p-2">Opportunity 2</td>
                <td className="border p-2">Warm Lead</td>
                <td className="border p-2 text-right">$204,204.00</td>
                <td className="border p-2 text-right">$123,405.00</td>
                <td className="border p-2 text-right">20-08-2026</td>
                <td className="border p-2">
                    <button className="mx-2 bg-blue-500 text-white rounded-md py-1 px-2 cursor-pointer">
                        View
                    </button>
                </td>
            </tr>
            <tr className="odd:bg-white even:bg-gray-50">
                <td className="border p-2 bg-lime-200"></td>
                <td className="border p-2">Opportunity 2</td>
                <td className="border p-2">Completed Demo</td>
                <td className="border p-2 text-right">$204,204.00</td>
                <td className="border p-2 text-right">$123,405.00</td>
                <td className="border p-2 text-right">20-08-2026</td>
                <td className="border p-2">
                    <button className="mx-2 bg-blue-500 text-white rounded-md py-1 px-2 cursor-pointer">
                        View
                    </button>
                </td>
            </tr>
            <tr className="odd:bg-white even:bg-gray-50">
                <td className="border p-2 bg-orange-200"></td>
                <td className="border p-2">Opportunity 3</td>
                <td className="border p-2">Negotiation</td>
                <td className="border p-2 text-right">$204,204.00</td>
                <td className="border p-2 text-right">$123,405.00</td>
                <td className="border p-2 text-right">20-08-2026</td>
                <td className="border p-2">
                    <button className="mx-2 bg-blue-500 text-white rounded-md py-1 px-2 cursor-pointer">
                        View
                    </button>
                </td>
            </tr>
            </tbody>
        </table>
    </div>
}

const OtherSection : React.FC<{ label: string; }> = ({ label })=> {
    return <div className="border border-slate-400 rounded-md p-4">
        <h3 className="text-xl">{label}</h3>
        <div className="text-lg space-x-2 flex">
            <div>
                Total Opportunities: <strong>9</strong>
            </div>
            <div>
                Expected Value: <strong>$2,607,450.00</strong>
            </div>
        </div>
        <table className="mt-2 table-auto w-full border-collapse border border-gray-300">
            <thead>
            <tr className="bg-gray-100">
                <th className="border p-2 text-left"></th>
                <th className="border p-2 text-left">Name</th>
                <th className="border p-2 text-left">Stage</th>
                <th className="border p-2 text-right">Value</th>
                <th className="border p-2 text-right">Expected Value</th>
                <th className="border p-2 text-left">Close Date</th>
                <th className="border p-2 text-left">Options</th>
            </tr>
            </thead>
            <tbody>
            <tr className="odd:bg-white even:bg-gray-50">
                <td className="border p-2 bg-gray-200"></td>
                <td className="border p-2">Opportunity 1</td>
                <td className="border p-2">Cold Lead</td>
                <td className="border p-2 text-right">$204,204.00</td>
                <td className="border p-2 text-right">$123,405.00</td>
                <td className="border p-2 text-right">20-08-2026</td>
                <td className="border p-2">
                    <button className="mx-2 bg-blue-500 text-white rounded-md py-1 px-2 cursor-pointer">
                        View
                    </button>
                </td>
            </tr>
            <tr className="odd:bg-white even:bg-gray-50">
                <td className="border p-2 bg-gray-200"></td>
                <td className="border p-2">Opportunity 2</td>
                <td className="border p-2">Warm Lead</td>
                <td className="border p-2 text-right">$204,204.00</td>
                <td className="border p-2 text-right">$123,405.00</td>
                <td className="border p-2 text-right">20-08-2026</td>
                <td className="border p-2">
                    <button className="mx-2 bg-blue-500 text-white rounded-md py-1 px-2 cursor-pointer">
                        View
                    </button>
                </td>
            </tr>
            <tr className="odd:bg-white even:bg-gray-50">
                <td className="border p-2 bg-gray-200"></td>
                <td className="border p-2">Opportunity 2</td>
                <td className="border p-2">Completed Demo</td>
                <td className="border p-2 text-right">$204,204.00</td>
                <td className="border p-2 text-right">$123,405.00</td>
                <td className="border p-2 text-right">20-08-2026</td>
                <td className="border p-2">
                    <button className="mx-2 bg-blue-500 text-white rounded-md py-1 px-2 cursor-pointer">
                        View
                    </button>
                </td>
            </tr>
            <tr className="odd:bg-white even:bg-gray-50">
                <td className="border p-2 bg-gray-200"></td>
                <td className="border p-2">Opportunity 3</td>
                <td className="border p-2">Negotiation</td>
                <td className="border p-2 text-right">$204,204.00</td>
                <td className="border p-2 text-right">$123,405.00</td>
                <td className="border p-2 text-right">20-08-2026</td>
                <td className="border p-2">
                    <button className="mx-2 bg-blue-500 text-white rounded-md py-1 px-2 cursor-pointer">
                        View
                    </button>
                </td>
            </tr>
            </tbody>
        </table>
        <button className="mt-4 mx-auto bg-blue-500 text-white block px-10 py-2 rounded-md cursor-pointer">View More</button>
    </div>
}
