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

/**
 * Categorical slots for grouped series, assigned in this fixed order and never
 * cycled — a series keeps its hue as other series come and go. Slots 1 and 2 are
 * the same blue and orange the ungrouped charts use.
 *
 * Validated as a set against a light surface: worst adjacent colour-vision-
 * deficient separation ΔE 9.1, worst normal-vision ΔE 19.6. Three of the slots
 * sit under 3:1 contrast on white, so the grouped view ships a value table
 * alongside the bars rather than leaving identity to colour alone.
 */
export const groupPalette = [
    "#2a78d6",
    "#eb6834",
    "#1baf7a",
    "#eda100",
    "#e87ba4",
    "#008300",
    "#4a3aa7",
    "#e34948",
] as const;

/** Series beyond the palette are folded into one bucket rather than given a new hue. */
export const MAX_GROUP_SERIES = groupPalette.length;

export const groupColor = (index: number) => groupPalette[Math.min(index, MAX_GROUP_SERIES - 1)];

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
