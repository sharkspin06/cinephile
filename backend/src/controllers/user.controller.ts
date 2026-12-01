import { Response } from 'express';
import { Profile } from '@prisma/client';
import { AuthRequest } from '../middleware/auth.middleware';
import { distanceBetween } from '../utils/distance.util';
import { toPublicProfile } from '../utils/location.util';
import { blockedUserIds, isBlockedBetween } from './safety.controller';
import { prisma } from '../lib/prisma';

type ProfileWithScore = ReturnType<typeof toPublicProfile<Profile>> & {
  matchScore: number;
  distance?: number;
};

// Most people one Discover request returns. The app asks again when its stack runs out, and anyone
// already liked or passed is left out, so the next request brings the next best people.
const DISCOVER_BATCH = 50;
// Upper bound on candidates scored per request, so a large user base can't make Discover slow
const CANDIDATE_LIMIT = 1000;

// "Interested in" is stored as man / woman / everyone. Older profiles used male / female.
const GENDER_ALIASES: Record<string, string> = { male: 'man', female: 'woman', men: 'man', women: 'woman' };
const normalizeGender = (value: string) => GENDER_ALIASES[value.toLowerCase()] ?? value.toLowerCase();

/** Genders this person wants to see, or null for everyone (also when they haven't said) */
const wantedGenders = (profile: Profile): string[] | null => {
  const wanted = profile.preferredGender.map(normalizeGender);
  return wanted.length === 0 || wanted.includes('everyone') ? null : wanted;
};

/** Every spelling another profile may have used for this person's gender in "interested in" */
const genderSpellings = (gender: string) => {
  const g = normalizeGender(gender);
  return [g, ...Object.keys(GENDER_ALIASES).filter((alias) => GENDER_ALIASES[alias] === g)];
};

/**
 * How well two people fit, used only to order Discover (a score of 0 still shows):
 * shared top films count most, then shared genres, then wanting the same kind of relationship.
 */
const calculateMatchScore = (me: Profile, them: Profile): number => {
  const shared = (a: string[], b: string[]) => a.filter((x) => b.includes(x)).length;
  return shared(me.topFilms, them.topFilms) * 3 + shared(me.interests, them.interests) * 2 + shared(me.relationshipGoals, them.relationshipGoals);
};

/** People already liked or passed */
const getInteractedUserIds = async (currentUserId: string): Promise<string[]> => {
  const [likes, passes] = await Promise.all([
    prisma.like.findMany({ where: { fromUserId: currentUserId }, select: { toUserId: true } }),
    prisma.pass.findMany({ where: { fromUserId: currentUserId }, select: { toUserId: true } }),
  ]);
  return [...new Set([...likes.map((l) => l.toUserId), ...passes.map((p) => p.toUserId)])];
};

/**
 * People who fit both ways: each is a gender the other wants to see, and each one's age is inside the
 * other's age range. Distance is checked afterwards, since it needs both locations.
 */
const fetchCandidates = (me: Profile, excludedUserIds: string[]) => {
  const myWanted = wantedGenders(me);
  return prisma.profile.findMany({
    where: {
      userId: { not: me.userId, notIn: excludedUserIds },
      // They're a gender I want to see
      ...(myWanted ? { gender: { in: myWanted.flatMap(genderSpellings) } } : {}),
      // I'm a gender they want to see (empty "interested in" means everyone)
      OR: [
        { preferredGender: { isEmpty: true } },
        { preferredGender: { hasSome: ['everyone', ...genderSpellings(me.gender)] } },
      ],
      // Their age fits my range, and my age fits theirs
      age: { gte: me.preferredAgeMin, lte: me.preferredAgeMax },
      preferredAgeMin: { lte: me.age },
      preferredAgeMax: { gte: me.age },
    },
    orderBy: { createdAt: 'desc' },
    take: CANDIDATE_LIMIT,
  });
};

/** Inside both people's distance limits. Without both locations, distance can't be checked, so they stay. */
const withinDistance = (me: Profile, them: Profile, distance: number | undefined) =>
  distance === undefined ||
  ((me.preferredDistance == null || distance <= me.preferredDistance) &&
    (them.preferredDistance == null || distance <= them.preferredDistance));

/**
 * Discover: people who fit both ways (gender, age and distance), best fit first, then nearest, then newest.
 * @route GET /api/users/discover
 * @access Private (requires authentication)
 */
export const discoverUsers = async (req: AuthRequest, res: Response) => {
  try {
    const currentUserId = req.userId;
    if (!currentUserId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const me = await prisma.profile.findUnique({ where: { userId: currentUserId } });
    if (!me) {
      return res.status(404).json({
        error: 'Profile not found',
        message: 'Please complete your profile setup before discovering users',
      });
    }

    // Leave out people already liked/passed, and anyone blocked either way
    const [interactedUserIds, blockedIds] = await Promise.all([
      getInteractedUserIds(currentUserId),
      blockedUserIds(currentUserId),
    ]);
    const candidates = await fetchCandidates(me, [...interactedUserIds, ...blockedIds]);

    // Coordinates are used here and never sent: people see only the rounded distance
    const results: ProfileWithScore[] = [];
    for (const them of candidates) {
      const distance = distanceBetween(me, them);
      if (!withinDistance(me, them, distance)) continue;
      results.push({ ...toPublicProfile(them), matchScore: calculateMatchScore(me, them), distance });
    }

    // Candidates arrive newest first, and the sort keeps that order among equals
    results.sort(
      (a, b) =>
        b.matchScore - a.matchScore ||
        (a.distance ?? Number.MAX_SAFE_INTEGER) - (b.distance ?? Number.MAX_SAFE_INTEGER)
    );

    res.status(200).json(results.slice(0, DISCOVER_BATCH));
  } catch (error) {
    console.error('[Discover] Error:', error);
    res.status(500).json({ error: 'Internal server error', message: 'Failed to discover users' });
  }
};

/**
 * Get user by ID endpoint - Returns a specific user's profile
 * @route GET /api/users/:id
 * @access Private (requires authentication)
 * @param id - User ID to fetch
 */
export const getUserById = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    // Validate user ID parameter
    if (!id) {
      return res.status(400).json({ 
        error: 'Bad request',
        message: 'User ID is required'
      });
    }

    // Fetch user profile
    // Blocked either way: behave as if the profile doesn't exist
    const profile = (await isBlockedBetween(req.userId!, id))
      ? null
      : await prisma.profile.findUnique({ where: { userId: id } });

    if (!profile) {
      return res.status(404).json({ 
        error: 'User not found',
        message: `No profile found for user ID: ${id}`
      });
    }

    // Get current user's profile to calculate distance
    const currentProfile = await prisma.profile.findUnique({
      where: { userId: req.userId },
    });

    res.status(200).json({ ...toPublicProfile(profile), distance: distanceBetween(currentProfile, profile) });
  } catch (error) {
    console.error('[GetUser] Error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Failed to get user';
    res.status(500).json({ 
      error: 'Internal server error',
      message: errorMessage
    });
  }
};
