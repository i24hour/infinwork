'use client';

import { useState, useEffect, useMemo } from 'react';

interface ITimeTask {
    id: string;
    _id?: string;
    title: string;
    description: string;
    startTime: number;
    pausedElapsed: number;
    enabled: boolean;
    completed: boolean;
    completedAt?: number;
    targetTime?: number;
    events?: Array<{
        type: 'start' | 'pause' | 'complete';
        timestamp: number;
    }>;
}

interface TimerBaseline {
    closedMs: number;
    /** Start timestamp of the currently open running segment, or null if stopped. */
    runningSince: number | null;
}

function computeTimerBaseline(task: ITimeTask): TimerBaseline {
    if (task.completed && task.completedAt && (!task.events || task.events.length === 0)) {
        if (!task.startTime) {
            return { closedMs: Math.max(0, task.pausedElapsed || 0) * 1000, runningSince: null };
        }
        const completedMs = task.completedAt - task.startTime;
        return {
            closedMs: completedMs > 0 ? completedMs : Math.max(0, task.pausedElapsed || 0) * 1000,
            runningSince: null,
        };
    }

    if (!task.events || task.events.length === 0) {
        if (!task.enabled || task.completed) {
            return { closedMs: Math.max(0, task.pausedElapsed || 0) * 1000, runningSince: null };
        }
        return {
            closedMs: Math.max(0, task.pausedElapsed || 0) * 1000,
            runningSince: task.startTime || null,
        };
    }

    let closedMs = 0;
    let isRunning = false;
    let lastStartTime = 0;

    for (const ev of task.events) {
        if (ev.type === 'start') {
            if (!isRunning) {
                isRunning = true;
                lastStartTime = ev.timestamp;
            }
        } else if (ev.type === 'pause' || ev.type === 'complete') {
            if (isRunning) {
                closedMs += (ev.timestamp - lastStartTime);
                isRunning = false;
            }
        }
    }

    if (task.events[0].type !== 'start') {
        closedMs += Math.max(0, task.pausedElapsed || 0) * 1000;
    }

    return {
        closedMs,
        runningSince: isRunning && !task.completed ? lastStartTime : null,
    };
}

interface LiveTimerProps {
    task: ITimeTask;
    getElapsedSeconds: (task: ITimeTask, currentTime: number) => number;
    formatElapsed: (seconds: number) => string;
}

export function LiveTimer({ task, formatElapsed }: LiveTimerProps) {
    const [currentTime, setCurrentTime] = useState(() => Date.now());
    const baseline = useMemo(() => computeTimerBaseline(task), [task]);
    const isRunning = task.enabled && !task.completed && baseline.runningSince !== null;

    useEffect(() => {
        if (!isRunning) return;

        const interval = setInterval(() => {
            if (document.visibilityState === 'hidden') return;
            setCurrentTime(Date.now());
        }, 1000);

        return () => clearInterval(interval);
    }, [isRunning]);

    const elapsedMs = isRunning && baseline.runningSince !== null
        ? baseline.closedMs + Math.max(0, currentTime - baseline.runningSince)
        : baseline.closedMs;

    return (
        <span className="font-mono tabular-nums">
            {formatElapsed(Math.floor(elapsedMs / 1000))}
        </span>
    );
}

// A simpler global stat timer that just ticks up total numbers
export function LiveTotalTimer({
    tasks,
    formatElapsed,
    className = ""
}: {
    tasks: ITimeTask[],
    getElapsedSeconds: (task: ITimeTask, currentTime: number) => number,
    formatElapsed: (seconds: number) => string,
    className?: string
}) {
    const [currentTime, setCurrentTime] = useState(() => Date.now());

    const totals = useMemo(() => {
        let closedMs = 0;
        const runningStarts: number[] = [];
        for (const task of tasks) {
            const baseline = computeTimerBaseline(task);
            closedMs += baseline.closedMs;
            if (task.enabled && !task.completed && baseline.runningSince !== null) {
                runningStarts.push(baseline.runningSince);
            }
        }
        return { closedMs, runningStarts };
    }, [tasks]);

    useEffect(() => {
        if (totals.runningStarts.length === 0) return;

        const interval = setInterval(() => {
            if (document.visibilityState === 'hidden') return;
            setCurrentTime(Date.now());
        }, 1000);

        return () => clearInterval(interval);
    }, [totals.runningStarts.length]);

    let totalMs = totals.closedMs;
    for (const start of totals.runningStarts) {
        totalMs += Math.max(0, currentTime - start);
    }

    return (
        <span className={`font-mono tabular-nums ${className}`}>
            {formatElapsed(Math.floor(totalMs / 1000))}
        </span>
    );
}

function formatCountdown(totalSeconds: number) {
    const safe = Math.max(0, totalSeconds);
    const h = Math.floor(safe / 3600);
    const m = Math.floor((safe % 3600) / 60);
    const s = safe % 60;
    if (h > 0) {
        return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export function LivePauseCountdown({
    autoResumeAt,
    compact = false,
}: {
    autoResumeAt?: number;
    compact?: boolean;
}) {
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        if (!autoResumeAt) return;
        const interval = setInterval(() => {
            if (document.visibilityState === 'hidden') return;
            setNow(Date.now());
        }, 1000);
        return () => clearInterval(interval);
    }, [autoResumeAt]);

    if (!autoResumeAt) {
        return (
            <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-400">Paused</p>
                <p className="text-sm text-zinc-300">No auto-resume — tap play to continue</p>
            </div>
        );
    }

    const remainingSeconds = Math.max(0, Math.ceil((autoResumeAt - now) / 1000));
    const resumeLabel = new Date(autoResumeAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    return (
        <div className={`rounded-lg border border-amber-500/25 bg-amber-500/10 ${compact ? 'px-3 py-2' : 'px-4 py-3'}`}>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-400">Break remaining</p>
            <p className={`font-mono font-bold tabular-nums text-amber-300 ${compact ? 'text-2xl' : 'text-4xl'}`}>
                {formatCountdown(remainingSeconds)}
            </p>
            <p className="mt-0.5 text-xs text-zinc-400">Resumes at {resumeLabel}</p>
        </div>
    );
}
