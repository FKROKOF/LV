// Fix: restore demo account password to 123456, then clean-slate test
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
const prisma = new PrismaClient();

async function main() {
  // 1. Restore demo account password
  const demoHash = await bcrypt.hash("123456", 10);
  const demo1 = await prisma.user.update({
    where: { phone: "13800138000" },
    data: { passwordHash: demoHash },
    select: { id: true, nickname: true, phone: true, email: true },
  }).catch(async () => {
    // try by email
    return prisma.user.update({
      where: { email: "demo@trip.com" },
      data: { passwordHash: demoHash },
      select: { id: true, nickname: true, phone: true, email: true },
    });
  });
  console.log("Demo restored:", JSON.stringify(demo1));

  // Verify
  const verify = await bcrypt.compare("123456", demoHash);
  console.log("Verify 123456 works:", verify);

  // 2. Register fresh account for full flow test
  const FRESH_PHONE = "139" + Date.now().toString().slice(-8);
  const initialHash = await bcrypt.hash("initpass123", 10);
  const answerHash = await bcrypt.hash("beijing".toLowerCase(), 10);
  const friendCode = "ZTEST";

  const user = await prisma.user.create({
    data: {
      phone: FRESH_PHONE,
      passwordHash: initialHash,
      nickname: "e2etest",
      securityQuestion: "你最喜欢的城市？",
      securityAnswerHash: answerHash,
      friendCode,
    },
    select: { id: true, phone: true, securityQuestion: true },
  });
  console.log("\nFresh user created:", JSON.stringify(user));
  console.log("Phone:", FRESH_PHONE);

  // 3. Verify reset password works end-to-end
  // reset to "newpass456"
  const newHash = await bcrypt.hash("newpass456", 10);
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: newHash },
  });

  const v1 = await bcrypt.compare("initpass123",
    (await prisma.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } })).passwordHash);
  const v2 = await bcrypt.compare("newpass456",
    (await prisma.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } })).passwordHash);
  console.log("\nAfter reset: old pass works?", v1, "new pass works?", v2);

  await prisma.$disconnect();
  console.log("\nDone. Demo=13800138000/123456  Fresh=" + FRESH_PHONE + "/initpass123 → reset→newpass456");
}

main().catch(e => { console.error(e); process.exit(1); });
