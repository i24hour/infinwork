import { createHmac } from 'node:crypto';
import { findUsersWithAvatar, isDataImage } from '@/lib/avatar';
import { resolveAuthSecret } from '@/lib/auth-env';
import type { IChain, IChainMember } from '@/models/IChain';

/**
 * Chains store account emails in `createdBy`, `members[].userId` and
 * `members[].parentId`. Emails must never leave the server, so every ichain
 * response goes through `toPublicChain(s)`, which swaps them for public ids,
 * and write endpoints turn a public id back into an email with
 * `resolveMemberEmail`.
 */

type StoredMember = IChainMember & { _id?: unknown };

interface ChainIdentity {
    publicId: string;
    username: string | null;
    image: string | null;
}

// Keyed, so a guessed email can't be confirmed by hashing it.
const anonymousPublicId = (email: string) =>
    `user-${createHmac('sha256', resolveAuthSecret()).update(`ichain:${email}`).digest('hex').slice(0, 12)}`;

async function loadIdentities(emails: unknown[]): Promise<Map<string, ChainIdentity>> {
    const unique = [...new Set(emails.filter((email): email is string => typeof email === 'string' && email !== ''))];
    if (unique.length === 0) return new Map();

    const users = await findUsersWithAvatar({ email: { $in: unique } }, ['email', 'username']);
    return new Map(users.map((user) => {
        // Usernames can't contain "@" today; ignore any legacy one that does.
        const username = user.username && !user.username.includes('@') ? user.username : null;
        return [user.email, {
            // Same public id as /api/workers, so /workers/<id> links resolve.
            publicId: username || String(user._id),
            username,
            image: user.image || null,
        }];
    }));
}

/** The stored name falls back to the email's local part, which gives the email away. */
function publicName(member: StoredMember, identity?: ChainIdentity): string {
    if (identity?.username) return identity.username;
    const name = String(member.name || '');
    const localPart = String(member.userId).split('@')[0].toLowerCase();
    return !name || name.includes('@') || name.toLowerCase() === localPart ? 'Anonymous' : name;
}

export function isChainMember(chain: Pick<IChain, 'members'>, email?: string | null): boolean {
    return Boolean(email) && (chain.members || []).some((member) => member.userId === email);
}

/**
 * Who may delete a chain. Legacy chains without `createdBy` belong to their
 * members.
 */
export function isChainOwner(chain: Pick<IChain, 'members' | 'createdBy'>, email?: string | null): boolean {
    if (!email) return false;
    return chain.createdBy ? chain.createdBy === email : isChainMember(chain, email);
}

/**
 * Client-safe copies of plain chain objects (`.toObject()` / lean). Fields are
 * listed explicitly so a new database field is never published by accident.
 */
export async function toPublicChains(chains: IChain[], viewerEmail?: string | null) {
    const identities = await loadIdentities(chains.flatMap((chain) => [
        chain.createdBy,
        ...(chain.members || []).flatMap((member) => [member.userId, member.parentId]),
    ]));
    const publicIdFor = (email?: string | null) =>
        email ? identities.get(email)?.publicId || anonymousPublicId(email) : undefined;

    return chains.map((chain) => ({
        _id: chain._id,
        name: chain.name,
        status: chain.status,
        totalTime: chain.totalTime,
        maxTime: chain.maxTime,
        lastStartedAt: chain.lastStartedAt,
        burstAt: chain.burstAt,
        createdAt: chain.createdAt,
        updatedAt: chain.updatedAt,
        createdBy: publicIdFor(chain.createdBy),
        isOwner: isChainOwner(chain, viewerEmail),
        // A group invite lets anyone holding it join, so only members get it.
        whatsappLink: isChainMember(chain, viewerEmail) ? chain.whatsappLink : undefined,
        members: (chain.members || []).map((member: StoredMember) => {
            const identity = identities.get(member.userId);
            return {
                _id: member._id,
                userId: publicIdFor(member.userId),
                parentId: publicIdFor(member.parentId) ?? null,
                isMe: Boolean(viewerEmail) && member.userId === viewerEmail,
                name: publicName(member, identity),
                image: identity?.image || (isDataImage(member.image) ? null : member.image),
                joinedAt: member.joinedAt,
                isWorking: member.isWorking,
                contributionTime: member.contributionTime,
                lastStartedAt: member.lastStartedAt,
                lastVisitAt: member.lastVisitAt,
                isStarter: member.isStarter,
            };
        }),
    }));
}

export async function toPublicChain(chain: IChain, viewerEmail?: string | null) {
    const [publicChain] = await toPublicChains([chain], viewerEmail);
    return publicChain;
}

/** Turn a public member id sent by the client back into that member's email. */
export async function resolveMemberEmail(
    chain: Pick<IChain, 'members'>,
    publicId: string,
    viewerEmail: string
): Promise<string | null> {
    // Tabs opened before emails were removed still send the viewer's own email.
    if (publicId === viewerEmail && isChainMember(chain, viewerEmail)) return viewerEmail;

    const emails = chain.members.map((member) => member.userId);
    const identities = await loadIdentities(emails);
    return emails.find((email) =>
        (identities.get(email)?.publicId || anonymousPublicId(email)) === publicId
    ) ?? null;
}
