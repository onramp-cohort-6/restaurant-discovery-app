import { prisma } from '../../src/client';
import { seedSuperAdmins, seedMembers } from './seedUsers';
import { seedCatalogueLists } from './seedCatalogue';
import { seedRestaurants } from './seedRestaurants';

async function main() {
  await seedSuperAdmins(prisma);
  await seedMembers(prisma);

  // Fixed lists first: restaurants and diners point to them
  await seedCatalogueLists(prisma);
  await seedRestaurants(prisma);
}
main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
