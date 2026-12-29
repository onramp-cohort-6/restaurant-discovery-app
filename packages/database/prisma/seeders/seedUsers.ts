import { PrismaClient, Prisma } from '../../src/generated/prisma/client';

// The seeded admin. seedRestaurants records it as the reviewer of the sample
// claims and the moderator of the hidden sample review.
export const SEED_ADMIN_EMAIL = 'admin@restaurant-discovery-app.local';

const SUPER_ADMINS: Prisma.UserCreateManyInput[] = [
  {
    email: SEED_ADMIN_EMAIL,
    firstName: 'Super',
    lastName: 'Admin',
  },
  // Add more super admins as needed
];

// Regular accounts. Owners and managers are members too: their role inside a
// restaurant comes from a membership, seeded together with the restaurants.
const MEMBERS: Prisma.UserCreateManyInput[] = [
  {
    email: 'member@example.com',
    firstName: 'Maya',
    lastName: 'Member',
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
