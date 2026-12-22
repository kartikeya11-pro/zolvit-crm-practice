import "dotenv/config";
import { prisma } from "../src/db";
import { hashPassword } from "../src/auth";
import { UserRole } from "../src/generated/prisma/client";

const SUPER_ADMIN_ID = process.env.SUPER_ADMIN_ID || "ZSA-0001";
const SUPER_ADMIN_NAME = process.env.SUPER_ADMIN_NAME || "Aarav Mehta";
const SUPER_ADMIN_EMAIL = (
  process.env.SUPER_ADMIN_EMAIL || "superadmin@zolvit.io"
)
  .trim()
  .toLowerCase();
const SUPER_ADMIN_PASSWORD = process.env.SUPER_ADMIN_PASSWORD || "Super@123";

async function main() {
  console.log("Seeding predefined Super Admin account...");

  const existing = await prisma.user.findFirst({
    where: {
      OR: [{ email: SUPER_ADMIN_EMAIL }, { loginId: SUPER_ADMIN_ID }],
    },
  });

  if (!existing) {
    const created = await prisma.user.create({
      data: {
        loginId: SUPER_ADMIN_ID,
        name: SUPER_ADMIN_NAME,
        email: SUPER_ADMIN_EMAIL,
        passwordHash: hashPassword(SUPER_ADMIN_PASSWORD),
        role: UserRole.SUPER_ADMIN,
        title: "Platform Super Admin",
        isActive: true,
        mustChangePassword: false,
        credentialsIssuedAt: new Date(),
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: created.id,
        actorEmail: created.email,
        actorRole: created.role,
        companyId: null,
        action: "SUPER_ADMIN_INITIALIZED",
        entityType: "User",
        entityId: created.id,
        summary: `Initialized predefined Super Admin (${created.loginId} / ${created.email}).`,
      },
    });

    console.log("Predefined Super Admin created!");
  } else {
    console.log("Predefined Super Admin already exists — leaving credentials intact.");
  }

  console.log("");
  console.log("==============================================");
  console.log("  PREDEFINED SUPER ADMIN CREDENTIALS");
  console.log(`  Login ID : ${SUPER_ADMIN_ID}`);
  console.log(`  Email    : ${SUPER_ADMIN_EMAIL}`);
  console.log(`  Password : ${SUPER_ADMIN_PASSWORD}`);
  console.log("==============================================");
  console.log("All Admin IDs (ADM-xxxx) are created & issued inside the Super Admin portal.");
  console.log("All Client IDs (CLT-xxx-xxxx) are created & issued inside each Company Admin portal.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
