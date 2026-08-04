import { ManageFields } from "../manage-fields";
import { ManageStages } from "../manage-stages";
import { ManageSettings } from "../manage-settings";

export default function SettingsRoute() {
    return (
        <>
            <ManageFields />
            <ManageStages />
            <ManageSettings />
        </>
    );
}
