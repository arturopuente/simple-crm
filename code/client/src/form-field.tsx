/**
 * Wraps one input with its label and its own validation message, so errors read
 * against the field that caused them instead of as one concatenated line.
 */
export const FormField: React.FC<{ label?: string; error?: string; children: React.ReactNode }> = ({ label, error, children }) => (
    <label className="block">
        {label && <span className="block text-sm font-medium mb-1">{label}</span>}
        {children}
        {error && <span className="block text-sm text-red-600 mt-1">{error}</span>}
    </label>
);

/** Errors that belong to the form as a whole: server failures and cross-field rules. */
export const FormError: React.FC<{ messages: string[] }> = ({ messages }) => {
    if (messages.length === 0) return null;
    return (
        <div role="alert" className="rounded border border-red-300 bg-red-50 p-3 space-y-1">
            {messages.map(message => (
                <p key={message} className="text-sm text-red-700">
                    {message}
                </p>
            ))}
        </div>
    );
};
