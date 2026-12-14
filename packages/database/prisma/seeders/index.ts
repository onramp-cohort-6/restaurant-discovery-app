import { prisma } from '../../src/client';
import { seedSuperAdmins, seedMembers } from './seedUsers';

async function main() {
  await seedSuperAdmins(prisma);
  await seedMembers(prisma);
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
