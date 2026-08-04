/** Shared button styles so actions across the app read as real buttons. */
const base = "inline-flex items-center justify-center px-3 py-1.5 rounded font-medium text-sm transition disabled:opacity-50 disabled:cursor-not-allowed";

export const buttonPrimary = `${base} bg-blue-500 text-white hover:bg-blue-600`;
export const buttonSecondary = `${base} bg-white text-gray-700 border border-gray-300 hover:bg-gray-100`;
export const buttonDanger = `${base} bg-red-500 text-white hover:bg-red-600`;

export const inputClass = "block w-full p-2 border border-gray-300 rounded";
