export interface ScoreEvent {
    type: 'start' | 'pause' | 'complete';
    timestamp: number;
}

export interface ScoreTask {
    events?: ScoreEvent[];
    startTime: number;
    pausedElapsed: number;
    enabled: boolean;
    completed: boolean;
    completedAt?: number;
    /** Set on historical cancelled tasks. */
    cancelledAt?: number;
}

export interface ScoreBreakdown {
    baseScore: number;
    idlePenalty: number;
    penalizedBaseScore: number;
    githubPoints: number;
    chainPoints: number;
    totalScore: number;
}

export interface BonusPointsSnapshot {
    timestamp: Date | string | number;
    points: number;
}

export type GithubPointsSnapshot = BonusPointsSnapshot;
export type ChainPointsSnapshot = BonusPointsSnapshot;

interface NormalizedSnapshot {
    timestamp: number;
    points: number;
}

interface CompiledSegment {
    start: number;
    end: number; // Infinity when open-ended
}

interface CompiledTask {
    taskStartTime: number;
    completed: boolean;
    actualCompletedAt: number | undefined;
    isLegacy: boolean;
    enabled: boolean;
    startTime: number;
    pausedElapsed: number;
    /** Base active ms added when synthetic events do not start with 'start'. */
    preEventPausedMs: number;
    /** Non-overlapping chronological active segments derived from syntheticEvents. */
    segments: CompiledSegment[];
    /** Prefix sum of closed durations: prefixMs[i] = sum of (end - start) for segments[0..i-1]. */
    prefixMs: number[];
    /** Total closed ms across all finite segments (plus open segment flagged separately). */
    totalClosedMs: number;
    /** Timestamp of the final event (Infinity if none). */
    lastEventTimestamp: number;
}

interface MergedInterval {
    start: number;
    end: number;
    /** Cumulative idle ms in [penaltyStart, start]. */
    prefixIdleMs: number;
}

interface ScoreIndex {
    /** Non-cancelled tasks sorted ascending by taskStartTime. */
    baseTasks: CompiledTask[];
    /** First taskStartTime across all tasks (including cancelled). */
    firstTrackedTaskStart: number;
    /** max(april1st2026Ist, firstTrackedTaskStart). */
    penaltyStart: number;
    /** Merged active intervals clamped to >= penaltyStart, with idle prefix sums. */
    mergedIdleIntervals: MergedInterval[];
}

export interface ScoreEvaluator {
    getBreakdown: (t: number) => ScoreBreakdown;
    getScore: (t: number) => number;
}

const IST_OFFSET_MS = 5.5 * 3600 * 1000;
const APRIL_1_2026_IST = Date.UTC(2026, 3, 1, 0, 0, 0, 0) - IST_OFFSET_MS;

const normalizedHistoryCache = new WeakMap<readonly BonusPointsSnapshot[], NormalizedSnapshot[]>();
const syntheticEventsCache = new WeakMap<ScoreTask, ScoreEvent[]>();
const actualCompletedAtCache = new WeakMap<ScoreTask, number | undefined>();
const compiledTaskCache = new WeakMap<ScoreTask, CompiledTask>();
const scoreIndexCache = new WeakMap<readonly ScoreTask[], ScoreIndex>();

function roundScore(value: number): number {
    return Math.round(value * 100) / 100;
}

function getActualCompletedAt(task: ScoreTask): number | undefined {
    if (actualCompletedAtCache.has(task)) {
        return actualCompletedAtCache.get(task);
    }

    let actualCompletedAt = task.completedAt;
    if (!actualCompletedAt && task.events?.length) {
        for (let i = task.events.length - 1; i >= 0; i--) {
            if (task.events[i].type === 'complete') {
                actualCompletedAt = task.events[i].timestamp;
                break;
            }
        }
    }
    if (task.completed && !actualCompletedAt && (!task.events || task.events.length === 0)) {
        actualCompletedAt = task.startTime + (task.pausedElapsed * 1000);
    }

    actualCompletedAtCache.set(task, actualCompletedAt);
    return actualCompletedAt;
}

function getSyntheticEvents(task: ScoreTask): ScoreEvent[] | null {
    if (!task.events || task.events.length === 0) {
        return null;
    }

    const cached = syntheticEventsCache.get(task);
    if (cached) {
        return cached;
    }

    let syntheticEvents: ScoreEvent[];
    if (task.events[0].type !== 'start' && task.startTime && task.startTime < task.events[0].timestamp) {
        syntheticEvents = [{ type: 'start', timestamp: task.startTime }, ...task.events];
    } else {
        syntheticEvents = task.events;
    }

    syntheticEventsCache.set(task, syntheticEvents);
    return syntheticEvents;
}

function compileTask(task: ScoreTask): CompiledTask {
    const cached = compiledTaskCache.get(task);
    if (cached) return cached;

    const firstEvent = task.events?.[0];
    const taskStartTime = firstEvent?.type === 'start'
        ? firstEvent.timestamp
        : (task.startTime || firstEvent?.timestamp || 0);
    const actualCompletedAt = getActualCompletedAt(task);
    const syntheticEvents = getSyntheticEvents(task);

    if (!syntheticEvents) {
        const compiled: CompiledTask = {
            taskStartTime,
            completed: task.completed,
            actualCompletedAt,
            isLegacy: true,
            enabled: task.enabled,
            startTime: task.startTime,
            pausedElapsed: task.pausedElapsed,
            preEventPausedMs: 0,
            segments: [],
            prefixMs: [0],
            totalClosedMs: 0,
            lastEventTimestamp: 0,
        };
        compiledTaskCache.set(task, compiled);
        return compiled;
    }

    const segments: CompiledSegment[] = [];
    const prefixMs: number[] = [0];
    let totalClosedMs = 0;
    let isRunning = false;
    let lastStartTime = 0;

    for (const ev of syntheticEvents) {
        if (ev.type === 'start') {
            if (!isRunning) {
                isRunning = true;
                lastStartTime = ev.timestamp;
            }
        } else if (ev.type === 'pause' || ev.type === 'complete') {
            if (isRunning) {
                segments.push({ start: lastStartTime, end: ev.timestamp });
                totalClosedMs += (ev.timestamp - lastStartTime);
                prefixMs.push(totalClosedMs);
                isRunning = false;
            }
        }
    }

    if (isRunning) {
        segments.push({ start: lastStartTime, end: Number.POSITIVE_INFINITY });
        prefixMs.push(totalClosedMs);
    }

    const preEventPausedMs = (task.pausedElapsed > 0 && syntheticEvents[0]?.type !== 'start')
        ? task.pausedElapsed * 1000
        : 0;
    const lastEventTimestamp = syntheticEvents[syntheticEvents.length - 1]?.timestamp ?? 0;

    const compiled: CompiledTask = {
        taskStartTime,
        completed: task.completed,
        actualCompletedAt,
        isLegacy: false,
        enabled: task.enabled,
        startTime: task.startTime,
        pausedElapsed: task.pausedElapsed,
        preEventPausedMs,
        segments,
        prefixMs,
        totalClosedMs,
        lastEventTimestamp,
    };

    compiledTaskCache.set(task, compiled);
    return compiled;
}

function getTaskActiveMsAt(task: CompiledTask, t: number, isCompletedByT: boolean): number {
    if (task.isLegacy) {
        if (!task.startTime || task.startTime > t) return 0;
        if (isCompletedByT) {
            const completedAtMs = task.actualCompletedAt ?? task.startTime;
            return completedAtMs - task.startTime;
        }
        if (!task.completed && !task.enabled) {
            return task.pausedElapsed * 1000;
        }
        return t - task.startTime;
    }

    const segs = task.segments;
    const len = segs.length;
    if (len === 0) return task.preEventPausedMs;

    // Fast path for the common case where t is at or after the final event
    if (t >= task.lastEventTimestamp) {
        let total = task.totalClosedMs;
        const last = segs[len - 1];
        if (last.end === Number.POSITIVE_INFINITY && !isCompletedByT && last.start <= t) {
            total += (t - last.start);
        }
        return total + task.preEventPausedMs;
    }

    // Fast path before the very first segment
    if (t < segs[0].start) {
        return task.preEventPausedMs;
    }

    // Binary search for the last segment with start <= t
    let lo = 0;
    let hi = len - 1;
    let idx = 0;
    while (lo <= hi) {
        const mid = (lo + hi) >>> 1;
        if (segs[mid].start <= t) {
            idx = mid;
            lo = mid + 1;
        } else {
            hi = mid - 1;
        }
    }

    let total = task.prefixMs[idx];
    const seg = segs[idx];
    if (seg.end <= t) {
        total += (seg.end - seg.start);
    } else if (!isCompletedByT) {
        total += (t - seg.start);
    }
    return total + task.preEventPausedMs;
}

function getScoreIndex(tasks: readonly ScoreTask[]): ScoreIndex {
    const cached = scoreIndexCache.get(tasks);
    if (cached) return cached;

    const baseTasks: CompiledTask[] = [];
    const rawIntervals: Array<{ start: number; end: number }> = [];
    let firstTrackedTaskStart = Number.POSITIVE_INFINITY;

    for (const rawTask of tasks) {
        const compiled = compileTask(rawTask);
        if (!compiled.taskStartTime) continue;

        if (compiled.taskStartTime < firstTrackedTaskStart) {
            firstTrackedTaskStart = compiled.taskStartTime;
        }

        if (!rawTask.cancelledAt) {
            baseTasks.push(compiled);
        }

        if (compiled.isLegacy) {
            if (compiled.startTime) {
                let end: number;
                if (compiled.completed && compiled.actualCompletedAt !== undefined) {
                    end = compiled.actualCompletedAt;
                } else if (!compiled.completed && !compiled.enabled) {
                    end = compiled.startTime + compiled.pausedElapsed * 1000;
                } else {
                    end = Number.POSITIVE_INFINITY;
                }
                if (end >= compiled.startTime) {
                    rawIntervals.push({ start: compiled.startTime, end });
                }
            }
        } else {
            for (const seg of compiled.segments) {
                const segEnd = seg.end === Number.POSITIVE_INFINITY && compiled.completed && compiled.actualCompletedAt !== undefined
                    ? compiled.actualCompletedAt
                    : seg.end;
                if (segEnd >= seg.start) {
                    rawIntervals.push({ start: seg.start, end: segEnd });
                }
            }
        }
    }

    baseTasks.sort((a, b) => a.taskStartTime - b.taskStartTime);

    const penaltyStart = Number.isFinite(firstTrackedTaskStart)
        ? Math.max(APRIL_1_2026_IST, firstTrackedTaskStart)
        : Number.POSITIVE_INFINITY;

    const mergedIdleIntervals: MergedInterval[] = [];
    if (Number.isFinite(penaltyStart) && rawIntervals.length > 0) {
        rawIntervals.sort((a, b) => a.start - b.start);

        let curStart = -1;
        let curEnd = -1;
        let hasCur = false;
        let prevEnd = penaltyStart;
        let idleSoFar = 0;

        for (const interval of rawIntervals) {
            if (interval.end <= penaltyStart) continue;
            const start = Math.max(interval.start, penaltyStart);
            const end = interval.end;

            if (!hasCur) {
                curStart = start;
                curEnd = end;
                hasCur = true;
            } else if (start <= curEnd) {
                if (end > curEnd) curEnd = end;
            } else {
                idleSoFar += (curStart - prevEnd);
                mergedIdleIntervals.push({ start: curStart, end: curEnd, prefixIdleMs: idleSoFar });
                prevEnd = curEnd;
                curStart = start;
                curEnd = end;
            }
        }

        if (hasCur) {
            idleSoFar += (curStart - prevEnd);
            mergedIdleIntervals.push({ start: curStart, end: curEnd, prefixIdleMs: idleSoFar });
        }
    }

    const index: ScoreIndex = {
        baseTasks,
        firstTrackedTaskStart,
        penaltyStart,
        mergedIdleIntervals,
    };

    scoreIndexCache.set(tasks, index);
    return index;
}

function computeBaseScoreFromIndex(index: ScoreIndex, t: number): number {
    const baseTasks = index.baseTasks;
    const len = baseTasks.length;
    if (len === 0) return 0;

    let totalTasks = 0;
    let completedTasks = 0;
    let runningTasksHours = 0;
    let completedTasksHours = 0;

    for (let i = 0; i < len; i++) {
        const task = baseTasks[i];
        if (task.taskStartTime > t) break;

        totalTasks++;

        const isCompletedByT = !!(task.completed && task.actualCompletedAt && task.actualCompletedAt <= t);
        const taskHours = getTaskActiveMsAt(task, t, isCompletedByT) / (1000 * 3600);

        if (isCompletedByT) {
            completedTasks++;
            completedTasksHours += taskHours;
        } else {
            runningTasksHours += taskHours;
        }
    }

    if (totalTasks === 0 || completedTasks === 0) return 0;

    const completionRate = completedTasks / totalTasks;
    const totalTimeHours = completedTasksHours + runningTasksHours;
    const avgTimePerTask = totalTimeHours / completedTasks;
    const clampedAvgTime = Math.max(avgTimePerTask, 0.5);
    const speedScore = 1 / clampedAvgTime;
    const volumeBonus = Math.log10(completedTasks + 1) * 2;
    return completionRate * speedScore * volumeBonus * 1000;
}

function computeIdlePenaltyFromIndex(index: ScoreIndex, t: number): number {
    if (!Number.isFinite(index.penaltyStart) || index.penaltyStart >= t) {
        return 0;
    }

    const intervals = index.mergedIdleIntervals;
    const len = intervals.length;
    if (len === 0) {
        return ((t - index.penaltyStart) / 1000) * 0.001;
    }

    // Binary search for the last merged interval with start <= t
    let lo = 0;
    let hi = len - 1;
    let idx = -1;
    while (lo <= hi) {
        const mid = (lo + hi) >>> 1;
        if (intervals[mid].start <= t) {
            idx = mid;
            lo = mid + 1;
        } else {
            hi = mid - 1;
        }
    }

    if (idx === -1) {
        return ((t - index.penaltyStart) / 1000) * 0.001;
    }

    const last = intervals[idx];
    const extraIdleMs = t > last.end ? (t - last.end) : 0;
    return ((last.prefixIdleMs + extraIdleMs) / 1000) * 0.001;
}

function getNormalizedHistory(history: readonly BonusPointsSnapshot[]): NormalizedSnapshot[] {
    const cached = normalizedHistoryCache.get(history);
    if (cached) {
        return cached;
    }

    const normalized: NormalizedSnapshot[] = [];
    let isSorted = true;
    let prevTimestamp = Number.NEGATIVE_INFINITY;

    for (const entry of history) {
        const rawTimestamp = entry?.timestamp;
        const timestamp = rawTimestamp instanceof Date
            ? rawTimestamp.getTime()
            : typeof rawTimestamp === 'number'
                ? rawTimestamp
                : new Date(rawTimestamp).getTime();

        if (!Number.isFinite(timestamp)) continue;
        const points = Math.max(0, Math.round(Number(entry?.points || 0)));

        if (timestamp < prevTimestamp) {
            isSorted = false;
        }
        prevTimestamp = timestamp;
        normalized.push({ timestamp, points });
    }

    if (!isSorted) {
        normalized.sort((a, b) => a.timestamp - b.timestamp);
    }

    normalizedHistoryCache.set(history, normalized);
    return normalized;
}

function getPointsFromNormalizedHistory(
    t: number,
    normalized: NormalizedSnapshot[] | null,
    fallback: number
): number {
    if (!normalized || normalized.length === 0) {
        return fallback;
    }

    let lo = 0;
    let hi = normalized.length - 1;
    let bestIdx = -1;

    while (lo <= hi) {
        const mid = (lo + hi) >>> 1;
        if (normalized[mid].timestamp <= t) {
            bestIdx = mid;
            lo = mid + 1;
        } else {
            hi = mid - 1;
        }
    }

    return bestIdx >= 0 ? normalized[bestIdx].points : 0;
}

/**
 * Creates a reusable evaluator that compiles tasks and bonus histories once.
 * Ideal for charting hundreds of historical timestamps or live 1-second ticks.
 */
export function createScoreEvaluator(
    tasks: readonly ScoreTask[],
    gamificationPoints: number = 0,
    _gamificationPointsLastUpdatedAt?: Date | string | number | null,
    githubPointsHistory?: BonusPointsSnapshot[] | null,
    chainPoints: number = 0,
    chainPointsHistory?: BonusPointsSnapshot[] | null
): ScoreEvaluator {
    const index = getScoreIndex(tasks);
    const githubFallback = Math.max(0, Math.round(gamificationPoints));
    const chainFallback = Math.max(0, Math.round(chainPoints));
    const normGithub = Array.isArray(githubPointsHistory) && githubPointsHistory.length > 0
        ? getNormalizedHistory(githubPointsHistory)
        : null;
    const normChain = Array.isArray(chainPointsHistory) && chainPointsHistory.length > 0
        ? getNormalizedHistory(chainPointsHistory)
        : null;

    const getBreakdown = (t: number): ScoreBreakdown => {
        const baseScore = computeBaseScoreFromIndex(index, t);
        const idlePenalty = computeIdlePenaltyFromIndex(index, t);
        const penalizedBaseScore = baseScore - idlePenalty;
        const githubPoints = getPointsFromNormalizedHistory(t, normGithub, githubFallback);
        const chainPointsAtTime = getPointsFromNormalizedHistory(t, normChain, chainFallback);
        const totalScore = baseScore + githubPoints + chainPointsAtTime - idlePenalty;

        return {
            baseScore: roundScore(baseScore),
            idlePenalty: roundScore(idlePenalty),
            penalizedBaseScore: roundScore(penalizedBaseScore),
            githubPoints: Math.round(githubPoints),
            chainPoints: Math.round(chainPointsAtTime),
            totalScore: roundScore(totalScore),
        };
    };

    return {
        getBreakdown,
        getScore: (t: number) => getBreakdown(t).totalScore,
    };
}

export function computeBaseScore(tasks: ScoreTask[], t: number): number {
    return computeBaseScoreFromIndex(getScoreIndex(tasks), t);
}

export function getScoreBreakdownAtTime(
    tasks: ScoreTask[],
    t: number,
    gamificationPoints: number = 0,
    gamificationPointsLastUpdatedAt?: Date | string | number | null,
    githubPointsHistory?: GithubPointsSnapshot[] | null,
    chainPoints: number = 0,
    chainPointsHistory?: ChainPointsSnapshot[] | null
): ScoreBreakdown {
    return createScoreEvaluator(
        tasks,
        gamificationPoints,
        gamificationPointsLastUpdatedAt,
        githubPointsHistory,
        chainPoints,
        chainPointsHistory
    ).getBreakdown(t);
}

export function getScoreAtTime(
    tasks: ScoreTask[],
    t: number,
    gamificationPoints: number = 0,
    gamificationPointsLastUpdatedAt?: Date | string | number | null,
    githubPointsHistory?: GithubPointsSnapshot[] | null,
    chainPoints: number = 0,
    chainPointsHistory?: ChainPointsSnapshot[] | null
): number {
    return getScoreBreakdownAtTime(
        tasks,
        t,
        gamificationPoints,
        gamificationPointsLastUpdatedAt,
        githubPointsHistory,
        chainPoints,
        chainPointsHistory
    ).totalScore;
}
