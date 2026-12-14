import { PrismaClient, Prisma } from '../../src/generated/prisma/client';

const SUPER_ADMINS: Prisma.UserCreateManyInput[] = [
  {
    email: 'admin@bootcamp-starter.local',
    name: 'Super Admin',
  },
  // Add more super admins as needed
];

// Regular accounts. Owners and managers are members too: their role inside a
// restaurant comes from a membership, seeded together with the restaurants.
const MEMBERS: Prisma.UserCreateManyInput[] = [
  {
    email: 'member@example.com',
    name: 'Maya Member',
  },
];

export async function seedSuperAdmins(prisma: PrismaClient) {
  console.log('Seeding super admins...');

  await prisma.user.createMany({
    data: SUPER_ADMINS.map((admin) => ({
      ...admin,
      isConfirmed: true,
      role: 'SUPER_ADMIN',
    })),
    skipDuplicates: true, // Safe to re-run
  });

  console.log(
    `Super admins: ${SUPER_ADMINS.map((u) => u.email).join(', ')} seeded.`,
  );
}

export async function seedMembers(prisma: PrismaClient) {
  console.log('Seeding members...');

  await prisma.user.createMany({
    data: MEMBERS.map((member) => ({
      ...member,
      isConfirmed: true,
      role: 'MEMBER',
    })),
    skipDuplicates: true, // Safe to re-run
  });

  console.log(`Members: ${MEMBERS.map((u) => u.email).join(', ')} seeded.`);
}
