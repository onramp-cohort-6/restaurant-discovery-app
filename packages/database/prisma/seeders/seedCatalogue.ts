import { PrismaClient } from '../../src/generated/prisma/client';

// Fixed lists. Imports map source names onto them; anything unmatched becomes
// the "other" cuisine (an unknown district fails the import row instead).
const CUISINES = [
  { slug: 'lebanese', name: 'Lebanese' },
  { slug: 'italian', name: 'Italian' },
  { slug: 'japanese', name: 'Japanese' },
  { slug: 'american', name: 'American' },
  { slug: 'french', name: 'French' },
  { slug: 'armenian', name: 'Armenian' },
  { slug: 'mexican', name: 'Mexican' },
  { slug: 'indian', name: 'Indian' },
  { slug: 'other', name: 'Other' },
];

// Beirut districts: "near downtown" means a branch in the Downtown area
const AREAS = [
  { slug: 'achrafieh', name: 'Achrafieh' },
  { slug: 'hamra', name: 'Hamra' },
  { slug: 'gemmayzeh', name: 'Gemmayzeh' },
  { slug: 'mar-mikhael', name: 'Mar Mikhael' },
  { slug: 'downtown', name: 'Downtown' },
  { slug: 'verdun', name: 'Verdun' },
  { slug: 'badaro', name: 'Badaro' },
  { slug: 'ras-beirut', name: 'Ras Beirut' },
];

// Ambiance tags. "Quiet" in search matches the quiet tag only.
const TAGS = [
  { slug: 'quiet', name: 'Quiet' },
  { slug: 'romantic', name: 'Romantic' },
  { slug: 'family-friendly', name: 'Family-friendly' },
  { slug: 'outdoor-seating', name: 'Outdoor seating' },
  { slug: 'live-music', name: 'Live music' },
  { slug: 'cozy', name: 'Cozy' },
  { slug: 'lively', name: 'Lively' },
  { slug: 'rooftop', name: 'Rooftop' },
  { slug: 'vegan-friendly', name: 'Vegan-friendly' },
  { slug: 'pet-friendly', name: 'Pet-friendly' },
];

export async function seedCatalogueLists(prisma: PrismaClient) {
  console.log('Seeding cuisines, areas and tags...');

  await prisma.cuisine.createMany({ data: CUISINES, skipDuplicates: true });
  await prisma.area.createMany({ data: AREAS, skipDuplicates: true });
  await prisma.tag.createMany({ data: TAGS, skipDuplicates: true });

  console.log(
    `Cuisines: ${CUISINES.length}, areas: ${AREAS.length}, tags: ${TAGS.length} seeded.`,
  );
}
