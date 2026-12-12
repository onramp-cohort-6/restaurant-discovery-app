-- DropForeignKey
ALTER TABLE "Membership" DROP CONSTRAINT "Membership_branchId_restaurantId_fkey";

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_branchId_restaurantId_fkey" FOREIGN KEY ("branchId", "restaurantId") REFERENCES "Branch"("id", "restaurantId") ON DELETE NO ACTION ON UPDATE CASCADE;

