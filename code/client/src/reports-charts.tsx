import type { ChartData, ChartOptions } from "chart.js";
import { Bar, Chart } from "react-chartjs-2";
import { MAX_GROUP_SERIES, chartColors, currencyTick, currencyTooltipLabel, groupColor } from "./chart-setup";
import { formatCurrency, formatMonth } from "./format";
import type { MonthlyStats } from "./types";

const OTHER_KEY = "Other";

/**
 * Caps the series at the palette size, folding the smallest groups into one
 * "Other" bucket — an extra series never gets an invented hue.
 */
const foldGroupKeys = (months: MonthlyStats[], groupKeys: string[]): string[] => {
    if (groupKeys.length <= MAX_GROUP_SERIES) return groupKeys;

    const totals = new Map<string, number>();
    for (const month of months) {
        for (const group of month.groups ?? []) {
            totals.set(group.key, (totals.get(group.key) ?? 0) + group.totalValue);
        }
    }

    const kept = [...groupKeys]
        .sort((a, b) => (totals.get(b) ?? 0) - (totals.get(a) ?? 0))
        .slice(0, MAX_GROUP_SERIES - 1);

    // Keep the server's ordering among the survivors, with "Other" last.
    return [...groupKeys.filter(key => kept.includes(key)), OTHER_KEY];
};

const valueForGroup = (month: MonthlyStats, key: string, keys: string[]): number => {
    const groups = month.groups ?? [];
    if (key !== OTHER_KEY) return groups.find(group => group.key === key)?.totalValue ?? 0;
    return groups
        .filter(group => !keys.includes(group.key))
        .reduce((total, group) => total + group.totalValue, 0);
};

/** Shared chrome: recessive grid, no vertical rules, money on the value axis. */
const baseScales = {
    x: { grid: { display: false }, ticks: { color: chartColors.text } },
    y: {
        beginAtZero: true,
        grid: { color: chartColors.grid },
        ticks: { color: chartColors.text, callback: currencyTick },
    },
};

const basePlugins = {
    legend: { position: "top" as const, labels: { color: chartColors.text, usePointStyle: true, boxWidth: 8 } },
    tooltip: { callbacks: { label: currencyTooltipLabel } },
};

const ChartFrame: React.FC<{ title: string; caption: string; children: React.ReactNode }> = ({ title, caption, children }) => (
    <div className="p-4 rounded border border-gray-300 bg-white space-y-2">
        <div>
            <h3 className="font-bold">{title}</h3>
            <p className="text-sm text-gray-600">{caption}</p>
        </div>
        <div className="h-72">{children}</div>
    </div>
);

/** A 2px surface gap keeps stacked segments legible where they meet. */
const barStyle = {
    borderColor: chartColors.surface,
    borderWidth: 2,
    borderRadius: 4,
    borderSkipped: false as const,
};

/**
 * The grouped view's numbers, beside the bars. Three of the categorical slots sit
 * under 3:1 contrast on a white surface, so identity cannot rest on the swatches
 * alone — this is that relief, and it answers "where is the pipeline concentrated"
 * more precisely than reading bar segments ever could.
 */
const GroupTotals: React.FC<{ months: MonthlyStats[]; series: string[] }> = ({ months, series }) => {
    const rows = series
        .map((key, index) => ({
            key,
            color: groupColor(index),
            total: months.reduce((sum, month) => sum + valueForGroup(month, key, series), 0),
        }))
        .filter(row => row.total > 0);
    const grandTotal = rows.reduce((sum, row) => sum + row.total, 0);

    return (
        <table className="w-full text-sm">
            <caption className="sr-only">Booked value by group across the range</caption>
            <tbody>
                {rows.map(row => (
                    <tr key={row.key} className="border-t border-gray-200">
                        <td className="py-1 pr-2 w-4">
                            <span
                                aria-hidden
                                className="inline-block w-3 h-3 rounded-sm align-middle"
                                style={{ backgroundColor: row.color }}
                            />
                        </td>
                        <td className="py-1 pr-2">{row.key}</td>
                        <td className="py-1 text-right font-mono">{formatCurrency(row.total)}</td>
                        <td className="py-1 pl-2 text-right text-gray-600 w-14">
                            {grandTotal > 0 ? `${Math.round((row.total / grandTotal) * 100)}%` : "—"}
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
};

/**
 * Pipeline growth month over month, as parts of one whole so a bar's height is
 * always the month's booked value.
 *
 * Ungrouped, the split is expected value against the rest — expected value is
 * `value x likelihood`, a *fraction of* booked value rather than a separate
 * amount, so stacking the two raw figures would make every bar `total + expected`
 * tall, a number that means nothing.
 *
 * Grouped, the split is by the chosen custom field instead, which answers a
 * different question: where the month's pipeline is concentrated.
 */
export const PipelineGrowthChart: React.FC<{
    months: MonthlyStats[];
    groupKeys?: string[];
    groupLabel?: string;
}> = ({ months, groupKeys, groupLabel }) => {
    const grouped = Boolean(groupKeys?.length);
    const series = grouped ? foldGroupKeys(months, groupKeys!) : [];

    const datasets = grouped
        ? series.map((key, index) => ({
              label: key,
              data: months.map(month => valueForGroup(month, key, series)),
              backgroundColor: groupColor(index),
              ...barStyle,
          }))
        : [
              {
                  label: "Expected value",
                  data: months.map(month => month.expectedValue),
                  backgroundColor: chartColors.expected,
                  ...barStyle,
              },
              {
                  label: "At risk",
                  data: months.map(month => month.atRisk),
                  backgroundColor: chartColors.booked,
                  ...barStyle,
              },
          ];

    const data: ChartData<"bar", number[], string> = {
        labels: months.map(month => formatMonth(month.month)),
        datasets,
    };

    const options: ChartOptions<"bar"> = {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: basePlugins,
        scales: { x: { ...baseScales.x, stacked: true }, y: { ...baseScales.y, stacked: true } },
    };

    const caption = grouped
        ? `Three months back through eight months ahead, split by ${groupLabel}. Bar height is the month's booked value.`
        : "Three months back through eight months ahead, by close date. Bar height is the month's booked value.";

    return (
        <ChartFrame title="Pipeline growth month over month" caption={caption}>
            <Bar data={data} options={options} />
        </ChartFrame>
    );
};

/** The grouped chart's companion table, rendered by the page beneath it. */
export const PipelineGroupTotals: React.FC<{ months: MonthlyStats[]; groupKeys: string[] }> = ({ months, groupKeys }) => (
    <GroupTotals months={months} series={foldGroupKeys(months, groupKeys)} />
);

/**
 * How the estimates tracked reality over the last twelve months. Bars carry the
 * actual booked value — magnitude is what bars are for — and a line carries the
 * expected value on the same money axis, so the reader reads one shape against the
 * other and the running gap between them is the estimate's error. A second set of
 * bars would have made that gap a per-month comparison instead of a trend, and there
 * is deliberately only ever one value scale here.
 */
export const ActualVsExpectedChart: React.FC<{ months: MonthlyStats[] }> = ({ months }) => {
    const data: ChartData<"bar" | "line", number[], string> = {
        labels: months.map(month => formatMonth(month.month)),
        datasets: [
            {
                type: "bar",
                label: "Actual value",
                data: months.map(month => month.totalValue),
                backgroundColor: chartColors.booked,
                borderRadius: 4,
                order: 2,
            },
            {
                type: "line",
                label: "Expected value",
                data: months.map(month => month.expectedValue),
                borderColor: chartColors.expected,
                backgroundColor: chartColors.expected,
                borderWidth: 2,
                pointRadius: 4,
                pointHoverRadius: 6,
                pointBorderColor: chartColors.surface,
                pointBorderWidth: 2,
                tension: 0.25,
                order: 1,
            },
        ],
    };

    const options: ChartOptions<"bar" | "line"> = {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: basePlugins,
        scales: baseScales,
    };

    return (
        <ChartFrame title="Actual vs expected, last 12 months" caption="Bars are what closed; the line is what the pipeline predicted.">
            <Chart type="bar" data={data} options={options} />
        </ChartFrame>
    );
};
