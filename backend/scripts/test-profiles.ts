/**
 * Fake profiles for testing Discover, likes, matches and chat. Every one has an email ending in
 * @test.cinephile.local, so they're easy to find and remove.
 *
 *   npx tsx scripts/test-profiles.ts create   adds 20 test profiles (skips any that already exist)
 *   npx tsx scripts/test-profiles.ts delete   removes every test profile, with their likes, matches and messages
 *
 * All test accounts sign in with the password below. They're placed a few km from the newest real profile
 * that has a location, so they show up in Discover with realistic distances.
 */
import bcrypt from 'bcrypt';
import { prisma } from '../src/lib/prisma';

const DOMAIN = '@test.cinephile.local';
const PASSWORD = 'Test1234!';

type Seed = {
  name: string;
  gender: 'woman' | 'man' | 'non-binary';
  age: number;
  wants: string[]; // man / woman / everyone
  ageRange: [number, number];
  km: number | null; // distance from the anchor profile; null = no location saved
  genres: string[];
  goals: string[];
  bio: string;
};

const SEEDS: Seed[] = [
  { name: 'Mika', gender: 'woman', age: 24, wants: ['everyone'], ageRange: [20, 32], km: 3, genres: ['Drama', 'Romance', 'Arthouse'], goals: ['Dating'], bio: 'Wong Kar-wai on repeat. Will cry at any Ghibli film.' },
  { name: 'Paolo', gender: 'man', age: 27, wants: ['everyone'], ageRange: [21, 33], km: 5, genres: ['Thriller', 'Neo-Noir', 'Crime'], goals: ['Dating', 'Serious Relationship'], bio: 'Letterboxd reviews longer than my texts.' },
  { name: 'Bea', gender: 'woman', age: 22, wants: ['everyone'], ageRange: [18, 28], km: 8, genres: ['Rom-Com', 'Comedy', 'Coming-of-Age'], goals: ['Friendship', 'Casual'], bio: 'Looking for a cinema buddy for weekday screenings.' },
  { name: 'Sam', gender: 'non-binary', age: 26, wants: ['everyone'], ageRange: [20, 34], km: 2, genres: ['Indie', 'Foreign Films', 'Documentary'], goals: ['Friendship'], bio: 'Film fest volunteer. Ask me about Lav Diaz.' },
  { name: 'Joaquin', gender: 'man', age: 30, wants: ['everyone'], ageRange: [24, 36], km: 12, genres: ['Sci-Fi', 'Action', 'Adventure'], goals: ['Dating'], bio: 'Villeneuve defender. Popcorn sharer.' },
  { name: 'Ria', gender: 'woman', age: 28, wants: ['everyone'], ageRange: [22, 35], km: 15, genres: ['Horror', 'Psychological', 'Mystery'], goals: ['Casual', 'Dating'], bio: 'A24 horror and a hand to hold during the jump scares.' },
  { name: 'Enzo', gender: 'man', age: 21, wants: ['everyone'], ageRange: [18, 26], km: 4, genres: ['Anime', 'Animation', 'Fantasy'], goals: ['Friendship'], bio: 'Satoshi Kon is the GOAT, fight me.' },
  { name: 'Lia', gender: 'woman', age: 25, wants: ['everyone'], ageRange: [20, 30], km: null, genres: ['Period Drama', 'Romance', 'Biopic'], goals: ['Serious Relationship'], bio: 'Pride & Prejudice (2005) is my comfort film.' },
  { name: 'Kai', gender: 'non-binary', age: 23, wants: ['everyone'], ageRange: [18, 30], km: 6, genres: ['Cult Classic', 'Satire', 'Comedy'], goals: ['Casual'], bio: 'Midnight screenings and bad movie nights.' },
  { name: 'Miguel', gender: 'man', age: 33, wants: ['everyone'], ageRange: [25, 38], km: 20, genres: ['War', 'Drama', 'Western'], goals: ['Serious Relationship'], bio: 'Old soul. Physical media collector.' },
  { name: 'Tala', gender: 'woman', age: 20, wants: ['everyone'], ageRange: [18, 25], km: 7, genres: ['Musical', 'Rom-Com', 'Animation'], goals: ['Dating'], bio: 'La La Land soundtrack is my personality.' },
  { name: 'Andre', gender: 'man', age: 26, wants: ['man'], ageRange: [20, 34], km: 9, genres: ['Arthouse', 'Drama', 'Foreign Films'], goals: ['Dating'], bio: 'Call Me By Your Name ruined me (in a good way).' },
  { name: 'Nico', gender: 'man', age: 29, wants: ['man'], ageRange: [22, 35], km: 11, genres: ['Film Noir', 'Crime', 'Thriller'], goals: ['Casual'], bio: 'Black-and-white films and black coffee.' },
  { name: 'Jess', gender: 'woman', age: 27, wants: ['woman'], ageRange: [21, 34], km: 5, genres: ['Indie', 'Coming-of-Age', 'Drama'], goals: ['Dating', 'Friendship'], bio: 'Portrait of a Lady on Fire, every winter.' },
  { name: 'Carla', gender: 'woman', age: 31, wants: ['man'], ageRange: [27, 38], km: 14, genres: ['Mystery', 'Crime', 'Period Drama'], goals: ['Serious Relationship'], bio: 'Agatha Christie adaptations and wine.' },
  { name: 'Rafa', gender: 'man', age: 24, wants: ['woman'], ageRange: [19, 28], km: 3, genres: ['Superhero', 'Action', 'Sci-Fi'], goals: ['Casual'], bio: 'Opening night, every Marvel release.' },
  { name: 'Ysa', gender: 'woman', age: 35, wants: ['everyone'], ageRange: [30, 45], km: 10, genres: ['Documentary', 'Biopic', 'Drama'], goals: ['Friendship'], bio: 'Documentaries over doomscrolling.' },
  { name: 'Leo', gender: 'man', age: 19, wants: ['everyone'], ageRange: [18, 22], km: 6, genres: ['Horror', 'Comedy', 'Anime'], goals: ['Friendship'], bio: 'Scream marathon every Halloween.' },
  { name: 'Dani', gender: 'non-binary', age: 28, wants: ['everyone'], ageRange: [21, 35], km: 400, genres: ['Sci-Fi', 'Indie', 'Arthouse'], goals: ['Dating'], bio: 'Long-distance cinephile. Tarkovsky and tea.' },
  { name: 'Gabby', gender: 'woman', age: 26, wants: ['everyone'], ageRange: [20, 33], km: null, genres: ['Romance', 'Rom-Com', 'Musical'], goals: ['Dating', 'Casual'], bio: 'Before Sunrise trilogy, in one sitting.' },
];

const birthdayFor = (age: number) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - age, d.getMonth() - 3); // a few months past their birthday
  return d;
};

async function create() {
  // Anchor near the newest real profile with a location (test profiles don't count)
  const anchor = await prisma.profile.findFirst({
    where: { latitude: { not: null }, longitude: { not: null }, user: { email: { not: { endsWith: DOMAIN } } } },
    orderBy: { updatedAt: 'desc' },
    select: { latitude: true, longitude: true },
  });
  // Real posters already in use, so some test profiles share top films with real people
  const posters = [
    ...new Set(
      (await prisma.profile.findMany({ select: { topFilms: true }, where: { user: { email: { not: { endsWith: DOMAIN } } } } })).flatMap(
        (p) => p.topFilms
      )
    ),
  ];
  const hashed = await bcrypt.hash(PASSWORD, 10);

  let created = 0;
  for (const [i, s] of SEEDS.entries()) {
    const email = `${s.name.toLowerCase()}${DOMAIN}`;
    if (await prisma.user.findUnique({ where: { email } })) continue;

    // Spread around the anchor; ~111 km per degree of latitude
    const angle = (i * 137.5 * Math.PI) / 180;
    const location =
      s.km !== null && anchor?.latitude != null && anchor.longitude != null
        ? {
            latitude: anchor.latitude + (s.km / 111) * Math.cos(angle),
            longitude: anchor.longitude + (s.km / 111) * Math.sin(angle),
          }
        : { latitude: null, longitude: null };

    await prisma.user.create({
      data: {
        email,
        password: hashed,
        profile: {
          create: {
            name: s.name,
            age: s.age,
            birthday: birthdayFor(s.age),
            gender: s.gender,
            bio: s.bio,
            location: s.km === null ? null : 'Nearby',
            ...location,
            photos: [],
            interests: s.genres,
            topFilms: posters.length ? [posters[i % posters.length], posters[(i + 3) % posters.length]].filter(Boolean) : [],
            relationshipGoals: s.goals,
            preferredGender: s.wants,
            preferredAgeMin: s.ageRange[0],
            preferredAgeMax: s.ageRange[1],
            preferredDistance: 100,
          },
        },
      },
    });
    created++;
  }
  const total = await prisma.user.count({ where: { email: { endsWith: DOMAIN } } });
  console.log(`Added ${created} test profiles (${total} in total). Sign in as e.g. mika${DOMAIN} with password ${PASSWORD}`);
  if (!anchor) console.log('No real profile has a location yet, so test profiles have none either.');
}

async function remove() {
  // Likes, passes, matches, messages and push tokens go with the account (cascade delete)
  const { count } = await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
  console.log(`Removed ${count} test profiles and everything linked to them.`);
}

const command = process.argv[2];
(command === 'create' ? create() : command === 'delete' ? remove() : Promise.reject(new Error('Use: create | delete')))
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
