import type { ChartData, ChartOptions } from "chart.js";
import { Bar, Chart } from "react-chartjs-2";
import { chartColors, currencyTick, currencyTooltipLabel } from "./chart-setup";
import { formatMonth } from "./format";
import type { MonthlyStats } from "./types";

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

/**
 * Pipeline growth month over month. Expected value is a *fraction of* booked value,
 * not a separate amount, so the two are stacked as parts of one whole: the expected
 * portion sits at the base and the unbacked remainder on top, making the full bar
 * height the month's booked value. Stacking the two raw figures instead would give
 * every bar a height of `total + expected`, a number that means nothing.
 */
export const PipelineGrowthChart: React.FC<{ months: MonthlyStats[] }> = ({ months }) => {
    const data: ChartData<"bar", number[], string> = {
        labels: months.map(month => formatMonth(month.month)),
        datasets: [
            {
                label: "Expected value",
                data: months.map(month => month.expectedValue),
                backgroundColor: chartColors.expected,
                borderColor: chartColors.surface,
                borderWidth: 1,
                borderRadius: 4,
                borderSkipped: false,
            },
            {
                label: "Unbacked value",
                data: months.map(month => Math.max(month.totalValue - month.expectedValue, 0)),
                backgroundColor: chartColors.booked,
                borderColor: chartColors.surface,
                borderWidth: 1,
                borderRadius: 4,
                borderSkipped: false,
            },
        ],
    };

    const options: ChartOptions<"bar"> = {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: basePlugins,
        scales: { x: { ...baseScales.x, stacked: true }, y: { ...baseScales.y, stacked: true } },
    };

    return (
        <ChartFrame title="Pipeline growth month over month" caption="Three months back through eight months ahead, by close date. Bar height is the month's booked value.">
            <Bar data={data} options={options} />
        </ChartFrame>
    );
};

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
