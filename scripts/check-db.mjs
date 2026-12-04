import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

const u = await prisma.user.findFirst({
  where: { phone: "13996908525" },
  select: { id: true, phone: true, securityQuestion: true, securityAnswerHash: true },
});
console.log("DB record:", JSON.stringify(u));
if (u?.securityQuestion) {
  console.log("Question bytes:", Buffer.from(u.securityQuestion, "utf-8").toString("hex"));
  console.log("Question length:", u.securityQuestion.length);
}
await prisma.$disconnect();
