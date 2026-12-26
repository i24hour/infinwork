'use client';

import React, { memo, useMemo, useState, useEffect, useRef } from 'react';
import { createChart, ColorType, CandlestickSeries, BaselineSeries, type IChartApi, type IPriceLine, type ISeriesApi, type CandlestickData, type LineData, type BaselineData, type Time, LineStyle } from 'lightweight-charts';
import { createScoreEvaluator, type GithubPointsSnapshot, type ChainPointsSnapshot } from '@/lib/score';
import { getInitialIsLightTheme } from '@/lib/client-cache';

export interface ChartEvent {
    type: 'start' | 'pause' | 'complete';
    timestamp: number;
}

export interface ChartTask {
    id: string;
    events?: ChartEvent[];
    startTime: number;
    pausedElapsed: number;
    enabled: boolean;
    completed: boolean;
    completedAt?: number;
}

interface PerformanceChartProps {
    tasks: ChartTask[];
    gamificationPoints?: number;
    gamificationPointsLastUpdatedAt?: Date | string | number | null;
    githubPointsHistory?: GithubPointsSnapshot[] | null;
    chainPoints?: number;
    chainPointsHistory?: ChainPointsSnapshot[] | null;
}

type ChartType = 'line' | 'candle' | 'daily';
type CandleInterval = '1m' | '5m' | '10m' | '15m' | '1h' | '1d';
type ChartRange = '7d' | '30d' | '90d' | '1y';

const RANGE_DAYS: Record<ChartRange, number> = {
    '7d': 7,
    '30d': 30,
    '90d': 90,
    '1y': 365,
};
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

type DailyScoreDay = {
    dateKey: string;
    timestamp: number;
    value: number;
    level: number;
    dayOfWeek: number;
    monthLabel: string;
    formattedDate: string;
};

type DailyScoreWeek = {
    weekStart: number;
    monthLabel?: string;
    days: Array<DailyScoreDay | null>;
};

const getIntervalMs = (interval: CandleInterval) => {
    switch (interval) {
        case '1m': return 60 * 1000;
        case '5m': return 5 * 60 * 1000;
        case '10m': return 10 * 60 * 1000;
        case '15m': return 15 * 60 * 1000;
        case '1h': return 60 * 60 * 1000;
        case '1d': return 24 * 60 * 60 * 1000;
        default: return 15 * 60 * 1000;
    }
};

function getMostRecent5PmIstTimestamp(referenceTime: number): number {
    const istDate = new Date(referenceTime + IST_OFFSET_MS);
    const todayFivePmIst = Date.UTC(
        istDate.getUTCFullYear(),
        istDate.getUTCMonth(),
        istDate.getUTCDate(),
        17,
        0,
        0,
        0
    ) - IST_OFFSET_MS;

    return referenceTime >= todayFivePmIst ? todayFivePmIst : todayFivePmIst - DAY_MS;
}

function getNext5PmIstTimestamp(referenceTime: number): number {
    return getMostRecent5PmIstTimestamp(referenceTime) + DAY_MS;
}

function getIstDayStart(timestamp: number): number {
    const istDate = new Date(timestamp + IST_OFFSET_MS);
    return Date.UTC(
        istDate.getUTCFullYear(),
        istDate.getUTCMonth(),
        istDate.getUTCDate(),
        0,
        0,
        0,
        0
    ) - IST_OFFSET_MS;
}

const istDateFormatter = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
});

const istMonthFormatter = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    month: 'short',
});

function formatIstDate(timestamp: number): string {
    return istDateFormatter.format(new Date(timestamp));
}

function formatIstMonth(timestamp: number): string {
    return istMonthFormatter.format(new Date(timestamp));
}

function getDailyScoreClass(value: number, level: number, isLightTheme: boolean): string {
    if (Math.abs(value) < 0.005 || level === 0) {
        return isLightTheme
            ? 'bg-[#ebedf0] hover:bg-[#d8dee4]'
            : 'bg-[#161b22] hover:bg-[#21262d]';
    }

    if (value > 0) {
        const colors = isLightTheme
            ? [
                'bg-[#9be9a8] hover:bg-[#7ee787]',
                'bg-[#40c463] hover:bg-[#2da44e]',
                'bg-[#30a14e] hover:bg-[#238636]',
                'bg-[#216e39] hover:bg-[#1a5d32]',
            ]
            : [
                'bg-[#0e4429] hover:bg-[#006d32]',
                'bg-[#006d32] hover:bg-[#26a641]',
                'bg-[#26a641] hover:bg-[#39d353]',
                'bg-[#39d353] hover:bg-[#56d364]',
            ];
        return colors[level - 1] || colors[colors.length - 1];
    }

    const colors = isLightTheme
        ? [
            'bg-[#ffaba8] hover:bg-[#ff938a]',
            'bg-[#ff7b72] hover:bg-[#f85149]',
            'bg-[#da3633] hover:bg-[#cf222e]',
            'bg-[#a40e26] hover:bg-[#82071e]',
        ]
        : [
            'bg-[#4c0519] hover:bg-[#7f1d1d]',
            'bg-[#7f1d1d] hover:bg-[#b91c1c]',
            'bg-[#dc2626] hover:bg-[#ef4444]',
            'bg-[#ff5a5f] hover:bg-[#ff7378]',
        ];
    return colors[level - 1] || colors[colors.length - 1];
}

function getFocusedRange(values: number[], referenceValue?: number): { minValue: number; maxValue: number } | null {
    if (!values.length) return null;

    const focusWindow = Math.max(24, Math.floor(values.length * 0.2));
    const focusValues = values.slice(-focusWindow);
    const latestValue = focusValues[focusValues.length - 1];

    let minValue = Math.min(...focusValues);
    let maxValue = Math.max(...focusValues);

    // Always keep the previous close line in the visible range.
    if (typeof referenceValue === 'number' && Number.isFinite(referenceValue)) {
        minValue = Math.min(minValue, referenceValue);
        maxValue = Math.max(maxValue, referenceValue);
    }

    const span = Math.max(maxValue - minValue, Math.max(Math.abs(latestValue), 1) * 0.05);
    const padding = Math.max(span * 0.2, 1);
    return {
        minValue: minValue - padding,
        maxValue: maxValue + padding,
    };
}

function getFocusedCandleRange(candles: CandlestickData[], referenceValue?: number): { minValue: number; maxValue: number } | null {
    if (!candles.length) return null;

    const focusWindow = Math.max(24, Math.floor(candles.length * 0.2));
    const focusCandles = candles.slice(-focusWindow);

    const lows = focusCandles.map((c) => c.low);
    const highs = focusCandles.map((c) => c.high);

    let minValue = Math.min(...lows);
    let maxValue = Math.max(...highs);
    const latestClose = focusCandles[focusCandles.length - 1]?.close ?? maxValue;
    if (typeof referenceValue === 'number' && Number.isFinite(referenceValue)) {
        minValue = Math.min(minValue, referenceValue);
        maxValue = Math.max(maxValue, referenceValue);
    }

    const anchorValue = typeof referenceValue === 'number' && Number.isFinite(referenceValue)
        ? referenceValue
        : latestClose;
    const span = Math.max(maxValue - minValue, Math.max(Math.abs(anchorValue), 1) * 0.05);
    const padding = Math.max(span * 0.2, 1);

    return {
        minValue: minValue - padding,
        maxValue: maxValue + padding,
    };
}


function snapToInterval(timestamp: number, interval: CandleInterval): number {
    const d = new Date(timestamp);
    if (interval === '1m') {
        d.setSeconds(0, 0);
    } else if (interval === '5m') {
        d.setSeconds(0, 0);
        d.setMinutes(Math.floor(d.getMinutes() / 5) * 5);
    } else if (interval === '10m') {
        d.setSeconds(0, 0);
        d.setMinutes(Math.floor(d.getMinutes() / 10) * 10);
    } else if (interval === '15m') {
        d.setSeconds(0, 0);
        d.setMinutes(Math.floor(d.getMinutes() / 15) * 15);
    } else if (interval === '1h') {
        d.setMinutes(0, 0, 0);
    } else if (interval === '1d') {
        d.setHours(0, 0, 0, 0);
    }
    return d.getTime();
}

export const PerformanceChart = memo(function PerformanceChart({
    tasks,
    gamificationPoints = 0,
    gamificationPointsLastUpdatedAt = null,
    githubPointsHistory = null,
    chainPoints = 0,
    chainPointsHistory = null
}: PerformanceChartProps) {
    const [chartType, setChartType] = useState<ChartType>('daily');
    const [interval, setIntervalVal] = useState<CandleInterval>('1d');
    const [range, setRange] = useState<ChartRange>('1y');
    const [isLightTheme, setIsLightTheme] = useState<boolean>(() => getInitialIsLightTheme());
    const [referenceNow, setReferenceNow] = useState(() => Date.now());
    const chartContainerRef = useRef<HTMLDivElement>(null);
    const dailyPanelRef = useRef<HTMLDivElement>(null);
    const dailyScrollRef = useRef<HTMLDivElement>(null);
    const chartRef = useRef<IChartApi | null>(null);
    const seriesRef = useRef<ISeriesApi<'Candlestick'> | ISeriesApi<'Line'> | ISeriesApi<'Baseline'> | null>(null);
    const priceLineRef = useRef<IPriceLine | null>(null);
    // lightweight-charts rejects updates older than the last point. Track the
    // last time we wrote so the 1s live loop can never move backwards.
    const lastRenderedTimeRef = useRef(0);
    const [hoveredDay, setHoveredDay] = useState<DailyScoreDay | null>(null);
    const [tooltipPosition, setTooltipPosition] = useState({ x: 240, y: 120 });
    const [isMobileViewport, setIsMobileViewport] = useState(false);
    // Drives the "today" heatmap cell and the rolling-year totals. It used to
    // be recomputed only at the 5 PM IST close, so today's cell froze.
    const [nowTick, setNowTick] = useState(() => Date.now());

    useEffect(() => {
        const timer = setInterval(() => setNowTick(Date.now()), 60_000);
        return () => clearInterval(timer);
    }, []);

    useEffect(() => {
        const root = document.documentElement;
        const syncTheme = () => {
            setIsLightTheme(root.getAttribute('data-theme') === 'light');
        };

        syncTheme();
        const observer = new MutationObserver(syncTheme);
        observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        const syncViewport = () => {
            setIsMobileViewport(window.innerWidth < 768);
        };

        syncViewport();
        window.addEventListener('resize', syncViewport);
        return () => window.removeEventListener('resize', syncViewport);
    }, []);

    useEffect(() => {
        let timeoutId: number | undefined;

        const scheduleReferenceRefresh = () => {
            const now = Date.now();
            const nextFivePmIst = getNext5PmIstTimestamp(now);
            timeoutId = window.setTimeout(() => {
                setReferenceNow(Date.now());
                scheduleReferenceRefresh();
            }, Math.max((nextFivePmIst - now) + 1000, 1000));
        };

        scheduleReferenceRefresh();

        return () => {
            if (timeoutId) {
                window.clearTimeout(timeoutId);
            }
        };
    }, []);

    // Compile tasks & bonus histories once per change for O(log N) queries
    const evaluator = useMemo(
        () => createScoreEvaluator(
            tasks,
            gamificationPoints,
            gamificationPointsLastUpdatedAt,
            githubPointsHistory,
            chainPoints,
            chainPointsHistory
        ),
        [tasks, gamificationPoints, gamificationPointsLastUpdatedAt, githubPointsHistory, chainPoints, chainPointsHistory]
    );
    const evaluatorRef = useRef(evaluator);
    useEffect(() => {
        evaluatorRef.current = evaluator;
    }, [evaluator]);

    // Pre-sort event timestamps once so candle high/low scans are O(log E) per bucket
    const sortedEventTimestamps = useMemo(() => {
        if (chartType !== 'candle') return [];
        const timestamps: number[] = [];
        for (const task of tasks) {
            if (!task.events) continue;
            for (const ev of task.events) {
                timestamps.push(ev.timestamp);
            }
        }
        timestamps.sort((a, b) => a - b);
        return timestamps;
    }, [chartType, tasks]);

    // Track the most recent 5 PM IST close and refresh it automatically after each daily close.
    const previousCloseTimestamp = useMemo(() => {
        return getMostRecent5PmIstTimestamp(referenceNow);
    }, [referenceNow]);

    const previousCloseValue = useMemo(() => {
        return evaluator.getScore(previousCloseTimestamp);
    }, [evaluator, previousCloseTimestamp]);
    const previousCloseValueRef = useRef(previousCloseValue);
    useEffect(() => {
        previousCloseValueRef.current = previousCloseValue;
    }, [previousCloseValue]);

    // Generate OHLC data (only computed when Line or Candle view is active)
    const chartData = useMemo(() => {
        if (chartType === 'daily') {
            return {
                candleData: [] as CandlestickData[],
                lineData: [] as LineData[],
                baselineData: [] as BaselineData[],
            };
        }
        const now = nowTick;
        const intervalMs = getIntervalMs(interval);
        const snappedNow = snapToInterval(now, interval);

        let startTime = snappedNow - (RANGE_DAYS[range] * DAY_MS);

        let dataPointsCount = Math.floor((now - startTime) / intervalMs);
        if (dataPointsCount > 500) {
            startTime = snappedNow - (500 * intervalMs);
            dataPointsCount = 500;
        }

        const candleData: CandlestickData[] = [];
        const lineData: LineData[] = [];
        const baselineData: BaselineData[] = [];

        // Reuse the previous bucket's close as the next bucket's open (cuts evals in half)
        let prevClose = evaluator.getScore(startTime);
        let evCursor = 0;
        if (chartType === 'candle' && sortedEventTimestamps.length > 0) {
            // Binary search first event > startTime
            let lo = 0;
            let hi = sortedEventTimestamps.length;
            while (lo < hi) {
                const mid = (lo + hi) >>> 1;
                if (sortedEventTimestamps[mid] <= startTime) lo = mid + 1;
                else hi = mid;
            }
            evCursor = lo;
        }

        for (let i = 0; i <= dataPointsCount; i++) {
            const T_start = startTime + (i * intervalMs);
            const T_end = Math.min(now, startTime + ((i + 1) * intervalMs));
            if (T_start >= now) break;

            const open = prevClose;
            const close = evaluator.getScore(T_end);
            prevClose = close;
            let high = Math.max(open, close);
            let low = Math.min(open, close);

            if (chartType === 'candle') {
                while (evCursor < sortedEventTimestamps.length && sortedEventTimestamps[evCursor] <= T_end) {
                    const ts = sortedEventTimestamps[evCursor++];
                    if (ts > T_start) {
                        const val = evaluator.getScore(ts);
                        const valBefore = evaluator.getScore(ts - 1);
                        if (val > high) high = val;
                        if (valBefore > high) high = valBefore;
                        if (val < low) low = val;
                        if (valBefore < low) low = valBefore;
                    }
                }
            }

            const timeSeconds = Math.floor(T_end / 1000) as Time;

            candleData.push({ time: timeSeconds, open, high, low, close });
            lineData.push({ time: timeSeconds, value: close });
            baselineData.push({ time: timeSeconds, value: close });
        }

        return { candleData, lineData, baselineData };
    }, [chartType, evaluator, sortedEventTimestamps, interval, range, nowTick]);

    // Autoscale callbacks are installed once when the chart is created. Read
    // the latest data through a ref so the y-axis doesn't scale to stale data.
    const chartDataRef = useRef(chartData);
    useEffect(() => {
        chartDataRef.current = chartData;
    }, [chartData]);

    const dailyScoreData = useMemo(() => {
        if (chartType !== 'daily') {
            return {
                weeks: [] as DailyScoreWeek[],
                positiveTotal: 0,
                negativeTotal: 0,
                netTotal: 0,
            };
        }
        const now = nowTick;
        const todayStart = getIstDayStart(now);
        const firstVisibleDay = todayStart - ((RANGE_DAYS[range] - 1) * DAY_MS);
        const firstDayOfWeek = new Date(firstVisibleDay + IST_OFFSET_MS).getUTCDay();
        const gridStart = firstVisibleDay - (firstDayOfWeek * DAY_MS);
        const rawDays: DailyScoreDay[] = [];

        let startScore = evaluator.getScore(firstVisibleDay);

        for (let dayStart = firstVisibleDay; dayStart <= todayStart; dayStart += DAY_MS) {
            const dayEnd = Math.min(dayStart + DAY_MS, now);
            const endScore = evaluator.getScore(dayEnd);
            const value = Math.round((endScore - startScore) * 100) / 100;
            startScore = endScore;
            const istDate = new Date(dayStart + IST_OFFSET_MS);

            rawDays.push({
                dateKey: new Date(dayStart).toISOString(),
                timestamp: dayStart,
                value,
                level: 0,
                dayOfWeek: istDate.getUTCDay(),
                monthLabel: formatIstMonth(dayStart),
                formattedDate: formatIstDate(dayStart),
            });
        }

        const maxPositive = Math.max(0, ...rawDays.map((day) => day.value));
        const maxNegative = Math.max(0, ...rawDays.map((day) => Math.abs(Math.min(0, day.value))));
        const days = rawDays.map((day) => {
            const magnitude = Math.abs(day.value);
            const maxMagnitude = day.value >= 0 ? maxPositive : maxNegative;
            const level = magnitude < 0.005 || maxMagnitude === 0
                ? 0
                : Math.min(4, Math.max(1, Math.ceil((magnitude / maxMagnitude) * 4)));
            return { ...day, level };
        });

        const dayMap = new Map(days.map((day) => [day.timestamp, day]));
        const weeks: DailyScoreWeek[] = [];
        let lastLabeledMonth: string | undefined;
        let lastLabeledWeekIndex = -3;

        for (let weekStart = gridStart; weekStart <= todayStart; weekStart += 7 * DAY_MS) {
            const weekDays: Array<DailyScoreDay | null> = [];
            for (let offset = 0; offset < 7; offset++) {
                const day = weekStart + (offset * DAY_MS);
                weekDays.push(dayMap.get(day) || null);
            }

            let monthLabel: string | undefined;
            for (const day of weekDays) {
                if (!day) continue;
                if (day.monthLabel !== lastLabeledMonth) {
                    if (weeks.length - lastLabeledWeekIndex >= 3) {
                        monthLabel = day.monthLabel;
                        lastLabeledWeekIndex = weeks.length;
                    }
                    lastLabeledMonth = day.monthLabel;
                    break;
                }
            }

            weeks.push({ weekStart, monthLabel, days: weekDays });
        }

        const positiveTotal = days.reduce((sum, day) => sum + Math.max(0, day.value), 0);
        const negativeTotal = days.reduce((sum, day) => sum + Math.min(0, day.value), 0);
        const netTotal = positiveTotal + negativeTotal;

        return {
            weeks,
            positiveTotal: Math.round(positiveTotal * 100) / 100,
            negativeTotal: Math.round(negativeTotal * 100) / 100,
            netTotal: Math.round(netTotal * 100) / 100,
        };
    }, [chartType, evaluator, range, nowTick]);

    const updateDailyTooltip = (event: React.MouseEvent<HTMLElement>, day: DailyScoreDay) => {
        const rect = dailyPanelRef.current?.getBoundingClientRect();
        if (rect) {
            const x = Math.min(Math.max(event.clientX - rect.left, 130), rect.width - 130);
            const y = Math.min(Math.max(event.clientY - rect.top - 42, 74), rect.height - 64);
            setTooltipPosition({ x, y });
        }
        setHoveredDay(day);
    };

    useEffect(() => {
        if (chartType !== 'daily' || !isMobileViewport) return;
        const scrollEl = dailyScrollRef.current;
        if (!scrollEl) return;

        // On phones, open the heatmap from the most recent weeks (right edge).
        const raf = window.requestAnimationFrame(() => {
            scrollEl.scrollLeft = scrollEl.scrollWidth;
        });

        return () => window.cancelAnimationFrame(raf);
    }, [chartType, isMobileViewport, dailyScoreData.weeks.length]);

    // Create/update chart container and base settings
    useEffect(() => {
        if (chartType === 'daily') {
            if (chartRef.current) {
                chartRef.current.remove();
                chartRef.current = null;
                seriesRef.current = null;
            }
            return;
        }

        if (!chartContainerRef.current) return;

        // Clear previous chart
        if (chartRef.current) {
            chartRef.current.remove();
            chartRef.current = null;
            seriesRef.current = null;
        }

        const chart = createChart(chartContainerRef.current, {
            layout: {
                background: { type: ColorType.Solid, color: 'transparent' },
                textColor: isLightTheme ? 'rgba(24, 24, 27, 0.75)' : 'rgba(255, 255, 255, 0.5)',
                fontFamily: "'Inter', -apple-system, sans-serif",
                fontSize: 11,
            },
            grid: {
                vertLines: { color: isLightTheme ? 'rgba(24, 24, 27, 0.06)' : 'rgba(255, 255, 255, 0.04)' },
                horzLines: { color: isLightTheme ? 'rgba(24, 24, 27, 0.06)' : 'rgba(255, 255, 255, 0.04)' },
            },
            crosshair: {
                vertLine: {
                    color: isLightTheme ? 'rgba(24, 24, 27, 0.18)' : 'rgba(255, 255, 255, 0.2)',
                    labelBackgroundColor: isLightTheme ? '#f4f4f5' : '#333',
                },
                horzLine: {
                    color: isLightTheme ? 'rgba(24, 24, 27, 0.18)' : 'rgba(255, 255, 255, 0.2)',
                    labelBackgroundColor: isLightTheme ? '#f4f4f5' : '#333',
                },
            },
            rightPriceScale: {
                borderColor: isLightTheme ? 'rgba(24, 24, 27, 0.12)' : 'rgba(255, 255, 255, 0.1)',
            },
            timeScale: {
                borderColor: isLightTheme ? 'rgba(24, 24, 27, 0.12)' : 'rgba(255, 255, 255, 0.1)',
                timeVisible: true,
                secondsVisible: false,
                tickMarkFormatter: (time: number) => {
                    const date = new Date(time * 1000);
                    return new Intl.DateTimeFormat('en-IN', {
                        timeZone: 'Asia/Kolkata',
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: false,
                    }).format(date);
                },
            },
            localization: {
                priceFormatter: (price: number) => price.toFixed(2),
                timeFormatter: (time: number) => {
                    const date = new Date(time * 1000);
                    return new Intl.DateTimeFormat('en-IN', {
                        timeZone: 'Asia/Kolkata',
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: false
                    }).format(date);
                }
            },
            handleScroll: true,
            handleScale: true,
        });

        chartRef.current = chart;

        if (chartType === 'candle') {
            const candleSeries = chart.addSeries(CandlestickSeries, {
                upColor: '#10b981',
                downColor: '#ef4444',
                borderDownColor: '#ef4444',
                borderUpColor: '#10b981',
                wickDownColor: '#ef4444',
                wickUpColor: '#10b981',
                priceLineVisible: false,
                lastValueVisible: false,
                autoscaleInfoProvider: () => {
                    const range = getFocusedCandleRange(chartDataRef.current.candleData, previousCloseValueRef.current);
                    if (!range) return null;
                    return { priceRange: range };
                },
            });

            priceLineRef.current = candleSeries.createPriceLine({
                price: previousCloseValueRef.current,
                color: isLightTheme ? 'rgba(0, 0, 0, 0.3)' : 'rgba(255, 255, 255, 0.4)',
                lineWidth: 1,
                lineStyle: LineStyle.Dashed,
                axisLabelVisible: false,
            });

            seriesRef.current = candleSeries;
        } else {
            const baselineSeries = chart.addSeries(BaselineSeries, {
                baseValue: { type: 'price' as const, price: previousCloseValueRef.current },
                topLineColor: '#10b981',
                topFillColor1: 'rgba(16, 185, 129, 0.28)',
                topFillColor2: 'rgba(16, 185, 129, 0.05)',
                bottomLineColor: '#ef4444',
                bottomFillColor1: 'rgba(239, 68, 68, 0.05)',
                bottomFillColor2: 'rgba(239, 68, 68, 0.28)',
                lineWidth: 2,
                crosshairMarkerVisible: true,
                crosshairMarkerRadius: 5,
                crosshairMarkerBorderColor: '#000',
                crosshairMarkerBackgroundColor: '#fff',
                priceLineVisible: false,
                lastValueVisible: false,
                autoscaleInfoProvider: () => {
                    const vals = chartDataRef.current.baselineData.map((d) => d.value);
                    const range = getFocusedRange(vals, previousCloseValueRef.current);
                    if (!range) return null;
                    return {
                        priceRange: range,
                    };
                },
            });

            priceLineRef.current = baselineSeries.createPriceLine({
                price: previousCloseValueRef.current,
                color: isLightTheme ? 'rgba(0, 0, 0, 0.3)' : 'rgba(255, 255, 255, 0.4)',
                lineWidth: 1,
                lineStyle: LineStyle.Dashed,
                axisLabelVisible: false,
            });

            seriesRef.current = baselineSeries;
        }

        // Apply initial data immediately so that auto-scaling aligns properly
        let dataLength = 0;
        if (chartType === 'candle') {
            (seriesRef.current as ISeriesApi<'Candlestick'>).setData(chartDataRef.current.candleData);
            dataLength = chartDataRef.current.candleData.length;
            lastRenderedTimeRef.current = dataLength > 0
                ? Number(chartDataRef.current.candleData[dataLength - 1].time)
                : 0;
        } else {
            (seriesRef.current as ISeriesApi<'Baseline'>).setData(chartDataRef.current.baselineData);
            dataLength = chartDataRef.current.baselineData.length;
            lastRenderedTimeRef.current = dataLength > 0
                ? Number(chartDataRef.current.baselineData[dataLength - 1].time)
                : 0;
        }
        
        if (dataLength > 0) {
            const nowInSeconds = Math.floor(Date.now() / 1000);
            const firstPoint = chartType === 'candle'
                ? chartDataRef.current.candleData[0]
                : chartDataRef.current.baselineData[0];
            const firstTime = typeof firstPoint?.time === 'number'
                ? firstPoint.time
                : nowInSeconds - (RANGE_DAYS[range] * 24 * 60 * 60);

            chart.timeScale().setVisibleRange({
                from: firstTime as unknown as import('lightweight-charts').Time,
                to: nowInSeconds as unknown as import('lightweight-charts').Time,
            });
        }

        const resizeObserver = new ResizeObserver((entries) => {
            for (const entry of entries) {
                const { width, height } = entry.contentRect;
                chart.applyOptions({ width, height });
            }
        });
        resizeObserver.observe(chartContainerRef.current);

        return () => {
            resizeObserver.disconnect();
            priceLineRef.current = null;
            chart.remove();
            chartRef.current = null;
            seriesRef.current = null;
        };
    }, [chartType, isLightTheme, range]);

    // Update the 5 PM IST baseline / price line in place without recreating the canvas
    useEffect(() => {
        if (chartType === 'daily' || !seriesRef.current) return;
        priceLineRef.current?.applyOptions({ price: previousCloseValue });
        if (chartType === 'line') {
            (seriesRef.current as ISeriesApi<'Baseline'>).applyOptions({
                baseValue: { type: 'price' as const, price: previousCloseValue },
            });
        }
    }, [chartType, previousCloseValue]);

    // Update data invisibly on poll (avoids calling fitContent and resetting pan)
    useEffect(() => {
        if (chartType === 'daily') return;
        if (!seriesRef.current) return;
        
        if (chartType === 'candle') {
            (seriesRef.current as ISeriesApi<'Candlestick'>).setData(chartData.candleData);
            lastRenderedTimeRef.current = chartData.candleData.length > 0
                ? Number(chartData.candleData[chartData.candleData.length - 1].time)
                : 0;
        } else {
            (seriesRef.current as ISeriesApi<'Baseline'>).setData(chartData.baselineData);
            lastRenderedTimeRef.current = chartData.baselineData.length > 0
                ? Number(chartData.baselineData[chartData.baselineData.length - 1].time)
                : 0;
        }
    }, [chartData, chartType]);

    // Live native update cycle (No React state changes triggered!)
    useEffect(() => {
        if (chartType === 'daily') return;

        const liveInterval = setInterval(() => {
            if (document.visibilityState === 'hidden') return;
            if (!seriesRef.current) return;

            const now = Date.now();
            const currentScore = evaluatorRef.current.getScore(now);
            const bucketTimeSeconds = Math.floor(snapToInterval(now, interval) / 1000);
            const lastRendered = lastRenderedTimeRef.current;
            const timeSeconds = Math.max(bucketTimeSeconds, lastRendered) as Time;

            if (chartType === 'line') {
                const baselineSeries = seriesRef.current as ISeriesApi<'Baseline'>;
                baselineSeries.update({
                    time: timeSeconds,
                    value: currentScore
                });
                lastRenderedTimeRef.current = Number(timeSeconds);
            } else {
                const candleSeries = seriesRef.current as ISeriesApi<'Candlestick'>;
                const lastCandle = chartDataRef.current.candleData[chartDataRef.current.candleData.length - 1];
                if (lastCandle && bucketTimeSeconds <= lastRendered) {
                    candleSeries.update({
                        time: timeSeconds,
                        open: lastCandle.open,
                        high: Math.max(lastCandle.high, currentScore),
                        low: Math.min(lastCandle.low, currentScore),
                        close: currentScore
                    });
                    lastRenderedTimeRef.current = Number(timeSeconds);
                } else {
                    candleSeries.update({
                        time: timeSeconds,
                        open: currentScore,
                        high: currentScore,
                        low: currentScore,
                        close: currentScore
                    });
                    lastRenderedTimeRef.current = Number(timeSeconds);
                }
            }
        }, 1000);

        return () => clearInterval(liveInterval);
    }, [interval, chartType]);

    return (
        <div className="bg-black rounded-2xl border border-white/10 p-6 flex flex-col w-full h-[500px]">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between mb-4 gap-4">
                <div>
                    <h2 className="text-xl font-semibold text-white">Performance Score</h2>
                    <p className="text-sm text-zinc-500 mt-1">Score = Completion × Speed × Volume</p>
                    <p className="text-xs text-zinc-600 mt-1">
                        * Dotted line represents the most recent 5 PM IST score
                    </p>
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                    {/* Chart Type Toggle */}
                    <div className={`flex rounded-lg p-1 border ${isLightTheme ? 'bg-black/5 border-black/10' : 'bg-white/5 border-white/10'}`}>
                        <button
                            onClick={() => setChartType('line')}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${chartType === 'line'
                                ? (isLightTheme ? 'bg-white text-zinc-900 border border-black/10 shadow-sm' : 'bg-zinc-800 text-white shadow-md')
                                : (isLightTheme ? 'text-zinc-600 hover:text-zinc-900' : 'text-zinc-500 hover:text-white')
                                }`}
                        >
                            Line
                        </button>
                        <button
                            onClick={() => setChartType('candle')}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${chartType === 'candle'
                                ? (isLightTheme ? 'bg-white text-zinc-900 border border-black/10 shadow-sm' : 'bg-zinc-800 text-white shadow-md')
                                : (isLightTheme ? 'text-zinc-600 hover:text-zinc-900' : 'text-zinc-500 hover:text-white')
                                }`}
                        >
                            Candle
                        </button>
                        <button
                            onClick={() => setChartType('daily')}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${chartType === 'daily'
                                ? (isLightTheme ? 'bg-white text-zinc-900 border border-black/10 shadow-sm' : 'bg-zinc-800 text-white shadow-md')
                                : (isLightTheme ? 'text-zinc-600 hover:text-zinc-900' : 'text-zinc-500 hover:text-white')
                                }`}
                        >
                            Daily score
                        </button>
                    </div>

                    <div className={`flex rounded-lg p-1 border ${isLightTheme ? 'bg-black/5 border-black/10' : 'bg-white/5 border-white/10'}`}>
                        {(['7d', '30d', '90d', '1y'] as ChartRange[]).map((item) => (
                            <button
                                key={item}
                                type="button"
                                onClick={() => setRange(item)}
                                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-all ${range === item
                                    ? (isLightTheme ? 'bg-white text-zinc-900 border border-black/10 shadow-sm' : 'bg-zinc-800 text-white shadow-md')
                                    : (isLightTheme ? 'text-zinc-600 hover:text-zinc-900' : 'text-zinc-500 hover:text-white')
                                    }`}
                            >
                                {item}
                            </button>
                        ))}
                    </div>

                    {/* Interval Selector (Candle Only) */}
                    {
                        chartType === 'candle' && (
                            <div className={`flex rounded-lg p-1 border ${isLightTheme ? 'bg-black/5 border-black/10' : 'bg-white/5 border-white/10'}`}>
                                {(['1m', '5m', '10m', '15m', '1h', '1d'] as CandleInterval[]).map((int) => (
                                    <button
                                        key={int}
                                        onClick={() => setIntervalVal(int)}
                                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${interval === int
                                            ? (isLightTheme ? 'bg-white text-zinc-900 border border-black/10 shadow-sm' : 'bg-zinc-800 text-white shadow-md')
                                            : (isLightTheme ? 'text-zinc-600 hover:text-zinc-900' : 'text-zinc-500 hover:text-white')
                                            }`}
                                    >
                                        {int}
                                    </button>
                                ))}
                            </div>
                        )
                    }

                </div >
            </div >

            {/* Chart Container */}
            {chartType === 'daily' ? (
                <div
                    ref={dailyPanelRef}
                    className={`relative flex-1 rounded-lg border px-3 py-3 sm:px-4 sm:py-4 md:px-5 md:py-5 overflow-hidden ${
                        isLightTheme
                            ? 'border-zinc-300 bg-white text-zinc-950'
                            : 'border-[#30363d] bg-[#0d1117] text-[#e6edf3]'
                    }`}
                >
                    {hoveredDay && (
                        <div
                            className={`pointer-events-none absolute z-30 max-w-[220px] -translate-x-1/2 rounded-md border px-2.5 py-1.5 text-xs shadow-lg ${
                                isLightTheme
                                    ? 'border-zinc-300 bg-white/95 text-zinc-900'
                                    : 'border-zinc-600 bg-[#161b22]/95 text-zinc-100'
                            }`}
                            style={{ left: tooltipPosition.x, top: tooltipPosition.y }}
                        >
                            <div className="flex items-center gap-1.5 font-semibold leading-tight">
                                <span
                                    className={`inline-block h-2 w-2 rounded-full ${
                                        hoveredDay.value > 0
                                            ? 'bg-[#2da44e]'
                                            : hoveredDay.value < 0
                                                ? 'bg-[#f85149]'
                                                : 'bg-zinc-400'
                                    }`}
                                />
                                <span>{hoveredDay.value >= 0 ? '+' : ''}{hoveredDay.value.toFixed(2)} points</span>
                            </div>
                            <div className={`mt-0.5 text-[11px] leading-tight ${isLightTheme ? 'text-zinc-600' : 'text-zinc-300'}`}>
                                {hoveredDay.formattedDate}
                            </div>
                        </div>
                    )}

                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-6">
                        <div>
                            <div className={`text-[22px] leading-tight sm:text-2xl md:text-[26px] font-semibold tracking-tight ${isLightTheme ? 'text-zinc-950' : 'text-[#e6edf3]'}`}>
                                {dailyScoreData.netTotal >= 0 ? '+' : ''}{dailyScoreData.netTotal.toFixed(2)} points in the last {range === '1y' ? 'year' : range}
                            </div>
                            <div className={`text-xs sm:text-sm mt-1 ${isLightTheme ? 'text-zinc-600' : 'text-[#8b949e]'}`}>
                                +{dailyScoreData.positiveTotal.toFixed(2)} gained / {dailyScoreData.negativeTotal.toFixed(2)} lost
                            </div>
                        </div>
                        <div className={`text-xs sm:text-sm ${isLightTheme ? 'text-zinc-500' : 'text-[#8b949e]'}`}>
                            Daily score
                        </div>
                    </div>

                    <div
                        ref={dailyScrollRef}
                        className="overflow-x-auto md:overflow-visible pb-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
                    >
                        <div className={`w-max ${isMobileViewport ? '' : 'md:w-full'}`}>
                            <div
                                className="ml-7 sm:ml-9 mb-1 grid gap-x-[3px]"
                                style={{ gridTemplateColumns: `repeat(${dailyScoreData.weeks.length}, ${isMobileViewport ? 11 : 12}px)` }}
                            >
                                {dailyScoreData.weeks.map((week) => (
                                    <div
                                        key={week.weekStart}
                                        className={`h-5 text-xs sm:text-sm font-medium ${isLightTheme ? 'text-zinc-700' : 'text-[#e6edf3]'}`}
                                    >
                                        {week.monthLabel || ''}
                                    </div>
                                ))}
                            </div>

                            <div className="flex">
                                <div className={`grid grid-rows-7 gap-[3px] pr-2 sm:pr-3 text-xs sm:text-sm ${isLightTheme ? 'text-zinc-700' : 'text-[#e6edf3]'}`}>
                                    <div className="h-[11px] sm:h-3" />
                                    <div className="h-[11px] sm:h-3 leading-[11px] sm:leading-3">Mon</div>
                                    <div className="h-[11px] sm:h-3" />
                                    <div className="h-[11px] sm:h-3 leading-[11px] sm:leading-3">Wed</div>
                                    <div className="h-[11px] sm:h-3" />
                                    <div className="h-[11px] sm:h-3 leading-[11px] sm:leading-3">Fri</div>
                                    <div className="h-[11px] sm:h-3" />
                                </div>

                                <div className="grid grid-flow-col grid-rows-7 gap-[3px]">
                                    {dailyScoreData.weeks.flatMap((week) => week.days.map((day, dayIndex) => {
                                        if (!day) {
                                            return <div key={`${week.weekStart}-${dayIndex}`} className={`${isMobileViewport ? 'h-[11px] w-[11px]' : 'h-3 w-3'} rounded-[3px]`} />;
                                        }

                                        const signedValue = `${day.value >= 0 ? '+' : ''}${day.value.toFixed(2)}`;

                                        return (
                                            <button
                                                key={day.dateKey}
                                                type="button"
                                                onMouseEnter={(event) => updateDailyTooltip(event, day)}
                                                onMouseMove={(event) => updateDailyTooltip(event, day)}
                                                onClick={(event) => updateDailyTooltip(event, day)}
                                                onMouseLeave={() => setHoveredDay(null)}
                                                className={`${isMobileViewport ? 'h-[11px] w-[11px]' : 'h-3 w-3'} rounded-[3px] outline-none ring-offset-2 transition-transform hover:scale-125 focus-visible:ring-2 ${
                                                    isLightTheme
                                                        ? 'ring-offset-white focus-visible:ring-zinc-950'
                                                        : 'ring-offset-[#0d1117] focus-visible:ring-[#e6edf3]'
                                                } ${getDailyScoreClass(day.value, day.level, isLightTheme)}`}
                                                aria-label={`${signedValue} points on ${day.formattedDate}`}
                                            >
                                                <span className="sr-only">{signedValue} points on {day.formattedDate}</span>
                                            </button>
                                        );
                                    }))}
                                </div>
                            </div>

                            <div className="mt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                <div className={`text-xs sm:text-sm ${isLightTheme ? 'text-zinc-600' : 'text-[#8b949e]'}`}>
                                    {hoveredDay
                                        ? `${hoveredDay.value >= 0 ? '+' : ''}${hoveredDay.value.toFixed(2)} points on ${hoveredDay.formattedDate}`
                                        : (isMobileViewport ? 'Tap a day to inspect the score movement' : 'Hover a day to inspect the score movement')}
                                </div>
                                <div className={`flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm ${isLightTheme ? 'text-zinc-600' : 'text-[#8b949e]'}`}>
                                    <span>Loss</span>
                                    {[4, 3, 2, 1].map((level) => (
                                        <span key={`loss-${level}`} className={`${isMobileViewport ? 'h-[11px] w-[11px]' : 'h-3 w-3'} rounded-[3px] ${getDailyScoreClass(-level, level, isLightTheme)}`} />
                                    ))}
                                    <span className={`${isMobileViewport ? 'h-[11px] w-[11px]' : 'h-3 w-3'} rounded-[3px] ${getDailyScoreClass(0, 0, isLightTheme)}`} />
                                    {[1, 2, 3, 4].map((level) => (
                                        <span key={`gain-${level}`} className={`${isMobileViewport ? 'h-[11px] w-[11px]' : 'h-3 w-3'} rounded-[3px] ${getDailyScoreClass(level, level, isLightTheme)}`} />
                                    ))}
                                    <span>Gain</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            ) : (
                <div ref={chartContainerRef} className="flex-1 w-full" />
            )}
        </div >
    );
});
