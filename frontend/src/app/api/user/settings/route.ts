import { NextRequest, NextResponse, after } from 'next/server';
import { getAuthorizedEmail } from '@/lib/mobile-auth';
import connectDB from '@/lib/mongodb';
import User from '@/models/User';
import ITimeTask from '@/models/ITimeTask';
import { ensureUserHasDefaultUsername } from '@/lib/username';
import { syncGithubForUserByEmail } from '@/lib/github-sync';
import { getScoreBreakdownAtTime } from '@/lib/score';
import { recomputeChainPointsForUsers } from '@/lib/chain-points';
import { isGithubOAuthConfigured } from '@/lib/auth-env';
import { allTasksAreHidden } from '@/lib/task-visibility';

export async function GET(request: NextRequest) {
    try {
        const email = await getAuthorizedEmail(request);
        if (!email) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        await connectDB();

        // Use Next.js after() so Vercel keeps the serverless function alive until
        // auto-sync finishes, without blocking the settings/sidebar response.
        after(async () => {
            await connectDB();
            await Promise.allSettled([
                syncGithubForUserByEmail(email).catch((syncError) => {
                    console.error('GitHub auto-sync failed in settings route:', syncError);
                }),
                recomputeChainPointsForUsers([email], { minIntervalMs: 2 * 60 * 1000 }).catch((chainError) => {
                    console.error('Chain points recompute failed in settings route:', chainError);
                }),
            ]);
        });

        const trimmedEmail = email.trim();
        const lowerEmail = trimmedEmail.toLowerCase();
        const emailQuery = trimmedEmail === lowerEmail ? lowerEmail : { $in: [trimmedEmail, lowerEmail] };

        const [existingUser, tasks] = await Promise.all([
            User.findOne({ email: emailQuery }).lean(),
            ITimeTask.find({ userId: emailQuery })
                .select('startTime pausedElapsed enabled completed completedAt events isPublic')
                .lean(),
        ]);

        const user = existingUser?.username
            ? existingUser
            : await ensureUserHasDefaultUsername(email);

        const scoreBreakdown = getScoreBreakdownAtTime(
            tasks,
            Date.now(),
            user?.points || 0,
            user?.githubPointsLastUpdatedAt || user?.githubConnectedAt || null,
            user?.githubPointsHistory || null,
            user?.chainPoints || 0,
            user?.chainPointsHistory || null
        );

        return NextResponse.json({ 
            username: user?.username || '', 
            email,
            isAdmin: Boolean(user?.isAdmin),
            points: scoreBreakdown.githubPoints,
            chainPoints: scoreBreakdown.chainPoints,
            totalScore: scoreBreakdown.totalScore,
            baseScore: scoreBreakdown.penalizedBaseScore,
            idlePenalty: scoreBreakdown.idlePenalty,
            githubUsername: user?.githubUsername || null,
            githubConnectedAt: user?.githubConnectedAt || null,
            githubCommitsTotal: user?.githubCommitsTotal || 0,
            githubSyncError: user?.githubSyncError || null,
            githubSyncRetryAt: user?.githubSyncRetryAt || null,
            githubOAuthConfigured: isGithubOAuthConfigured(),
            lastGithubSyncAt: user?.lastGithubSyncAt || null,
            githubPointsLastUpdatedAt: user?.githubPointsLastUpdatedAt || user?.githubConnectedAt || null,
            githubPointsHistory: user?.githubPointsHistory || [],
            chainPointsHistory: user?.chainPointsHistory || [],
            widgetConnected: Boolean(user?.widgetTokenHash),
            widgetTokenPrefix: user?.widgetTokenPrefix || null,
            allTasksHidden: allTasksAreHidden(tasks, Boolean(user?.tasksHidden)),
        });
    } catch (error) {
        console.error('Error fetching settings:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}

export async function POST(request: NextRequest) {
    try {
        const email = await getAuthorizedEmail(request);
        if (!email) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const body = await request.json().catch(() => null);
        const username = typeof body?.username === 'string' ? body.username : '';
        
        if (!username || username.length < 3 || username.length > 30) {
            return NextResponse.json({ error: 'Username must be between 3 and 30 characters' }, { status: 400 });
        }

        // Basic character validation
        const usernameRegex = /^[a-zA-Z0-9_]+$/;
        if (!usernameRegex.test(username)) {
            return NextResponse.json({ error: 'Username can only contain letters, numbers, and underscores' }, { status: 400 });
        }

        await connectDB();

        // Check if username is already taken by someone else
        const lowerUsername = username.trim().toLowerCase();
        const existingUser = await User.findOne({ 
            username: lowerUsername, 
            email: { $ne: email }
        });

        if (existingUser) {
            return NextResponse.json({ error: 'Username is already taken' }, { status: 409 });
        }

        // Upsert the user document
        const updatedUser = await User.findOneAndUpdate(
            { email },
            { $set: { username: lowerUsername } },
            { new: true, upsert: true }
        );

        return NextResponse.json({ success: true, username: updatedUser.username });
    } catch (error) {
        console.error('Error updating settings:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
