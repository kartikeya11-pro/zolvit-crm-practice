import "dotenv/config";
import { prisma } from "../src/db";
import { LeadStatus, NoteType } from "../src/generated/prisma/client";

async function main() {
  const leads = [
    {
      name: "Ananya Sharma",
      email: "ananya@brighttech.in",
      phone: "9840011223",
      company: "BrightTech Solutions",
      status: LeadStatus.QUALIFIED,
      source: "Referral",
    },
    {
      name: "Vikram Reddy",
      email: "vikram@coastalbuilds.in",
      phone: "9900112233",
      company: "Coastal Builds",
      status: LeadStatus.NEW,
      source: "LinkedIn",
    },
    {
      name: "Meera Nair",
      email: "meera@finflow.in",
      phone: "9811223344",
      company: "FinFlow Pvt Ltd",
      status: LeadStatus.WON,
      source: "Website",
    },
  ];

  for (const data of leads) {
    const lead = await prisma.lead.upsert({
      where: { email: data.email },
      update: {},
      create: data,
    });

    await prisma.note.create({
      data: {
        leadId: lead.id,
        type: NoteType.NOTE,
        content: `Initial lead imported from ${data.source}.`,
      },
    });
  }

  console.log("Seed complete.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });