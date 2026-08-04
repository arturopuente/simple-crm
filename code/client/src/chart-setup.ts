import {
    BarController,
    BarElement,
    CategoryScale,
    Chart,
    Legend,
    LineController,
    LineElement,
    LinearScale,
    PointElement,
    Tooltip,
} from "chart.js";

import { formatCurrency } from "./format";

/**
 * Chart.js is registered here, once, with only the controllers, elements, scales and
 * plugins the report charts actually draw. Importing `chart.js/auto` instead would
 * pull every chart type into the bundle, so anything new a chart needs gets added to
 * this list rather than side-stepping it.
 */
Chart.register(BarController, BarElement, LineController, LineElement, PointElement, CategoryScale, LinearScale, Tooltip, Legend);

/**
 * Two categorical hues, validated for colour-vision deficiency against a white
 * surface. Booked value keeps the same hue in both charts so the reader does not
 * have to relearn the legend between them.
 */
export const chartColors = {
    booked: "#2a78d6",
    expected: "#eb6834",
    surface: "#ffffff",
    grid: "#e5e7eb",
    text: "#374151",
} as const;

/** Axis ticks read as money, abbreviated so twelve of them fit without collision. */
export const currencyTick = (value: number | string) => {
    const amount = Number(value);
    return Math.abs(amount) >= 1000 ? `$${Math.round(amount / 1000).toLocaleString("en-US")}k` : formatCurrency(amount);
};

/**
 * Tooltips show the exact figure, since that is what the reader hovered for.
 * `TooltipItem<T>` is invariant in `T`, so a callback pinned to `"bar" | "line"`
 * will not satisfy a bar-only chart's options. Asking only for the two fields this
 * actually reads keeps it assignable from any chart type's tooltip item.
 */
export const currencyTooltipLabel = (item: {
    dataset: { label?: string };
    parsed: { y?: number | null };
}) => `${item.dataset.label ?? ""}: ${formatCurrency(item.parsed.y ?? 0)}`;
