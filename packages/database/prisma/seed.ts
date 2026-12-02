import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient, Role } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const adminName = process.env.ADMIN_NAME || "PayalERP Administrator";
  const adminEmail = process.env.ADMIN_EMAIL || "admin@payalerp.local";
  const adminPassword = process.env.ADMIN_PASSWORD || "PayalAdmin#2026!";

  // 1. Seed Main Retail Store
  const mainStore = await prisma.store.upsert({
    where: { code: "BLR-MAIN" },
    update: {
      name: "Main Retail Store",
      city: "Bengaluru",
      isMain: true,
    },
    create: {
      name: "Main Retail Store",
      code: "BLR-MAIN",
      city: "Bengaluru",
      address: "124 Commercial Street, Bengaluru 560001",
      phone: "+91 80 4123 8900",
      gstin: "29AABCP1234F1Z5",
      isMain: true,
    },
  });

  // 2. Seed Super Admin
  const passwordHash = await bcrypt.hash(adminPassword, 12);
  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      name: adminName,
      passwordHash,
      role: Role.SUPER_ADMIN,
      storeId: mainStore.id,
      isActive: true,
    },
    create: {
      name: adminName,
      email: adminEmail,
      passwordHash,
      role: Role.SUPER_ADMIN,
      storeId: mainStore.id,
      isActive: true,
    },
  });

  // 3. Seed Starter Staff Roles (idempotent)
  const staffHash = await bcrypt.hash("StaffPass#2026!", 10);
  await prisma.user.upsert({
    where: { email: "manager@payalerp.local" },
    update: {},
    create: {
      name: "Store Manager",
      email: "manager@payalerp.local",
      passwordHash: staffHash,
      role: Role.STORE_MANAGER,
      storeId: mainStore.id,
    },
  });

  await prisma.user.upsert({
    where: { email: "cashier@payalerp.local" },
    update: {},
    create: {
      name: "POS Cashier",
      email: "cashier@payalerp.local",
      passwordHash: staffHash,
      role: Role.CASHIER,
      storeId: mainStore.id,
    },
  });

  console.log("✅ PayalERP core store & users seeded (no fake demo data).");
}

main()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
