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

// Beirut neighbourhoods, inside the municipality only. The list is flat: some
// sit inside bigger quarters (Hamra and Raouche are in Ras Beirut), so an
// import picks the most specific name in an address. "Near downtown" means
// a branch in the Downtown area.
const AREAS = [
  { slug: 'achrafieh', name: 'Achrafieh' },
  { slug: 'ain-el-mreisseh', name: 'Ain El Mreisseh' },
  { slug: 'ain-el-tineh', name: 'Ain El Tineh' },
  { slug: 'bachoura', name: 'Bachoura' },
  { slug: 'badaro', name: 'Badaro' },
  { slug: 'clemenceau', name: 'Clemenceau' },
  { slug: 'downtown', name: 'Downtown' },
  { slug: 'gemmayzeh', name: 'Gemmayzeh' },
  { slug: 'geitawi', name: 'Geitawi' },
  { slug: 'hamra', name: 'Hamra' },
  { slug: 'karantina', name: 'Karantina' },
  { slug: 'koraytem', name: 'Koraytem' },
  { slug: 'manara', name: 'Manara' },
  { slug: 'mar-elias', name: 'Mar Elias' },
  { slug: 'mar-mikhael', name: 'Mar Mikhael' },
  { slug: 'mazraa', name: 'Mazraa' },
  { slug: 'ras-beirut', name: 'Ras Beirut' },
  { slug: 'raouche', name: 'Raouche' },
  { slug: 'saifi', name: 'Saifi' },
  { slug: 'sanayeh', name: 'Sanayeh' },
  { slug: 'sodeco', name: 'Sodeco' },
  { slug: 'tariq-el-jdideh', name: 'Tariq El Jdideh' },
  { slug: 'verdun', name: 'Verdun' },
  { slug: 'zuqaq-el-blat', name: 'Zuqaq El Blat' },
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
