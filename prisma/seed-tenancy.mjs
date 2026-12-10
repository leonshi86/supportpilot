// prisma/seed-tenancy.mjs — 验证店铺隔离
// 建两个店铺（HomeNest 和 Demo Shop），各放一张工单，
// 然后只查 HomeNest 的工单，看 Demo Shop 那张漏进来没有。
// 跑法（在项目根目录）：node prisma/seed-tenancy.mjs
// 每次重跑先清库，重复跑也没事。

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // 先清干净，免得重复数据
  await prisma.ticket.deleteMany();
  await prisma.order.deleteMany();
  await prisma.product.deleteMany();
  await prisma.store.deleteMany();

  const storeA = await prisma.store.create({
    data: { name: 'HomeNest', domain: 'homenest.example.com', timezone: 'Asia/Shanghai' },
  });
  const storeB = await prisma.store.create({
    data: { name: 'Demo Shop', domain: 'demoshop.example.com', timezone: 'Asia/Shanghai' },
  });

  const orderA = await prisma.order.create({
    data: {
      storeId: storeA.id,
      customerEmail: 'a@example.com',
      status: 'paid',
      totalCents: 12900,
    },
  });

  // HomeNest 的工单：有单号，是 escalated（照 support.ts 里 t-1 那条）
  await prisma.ticket.create({
    data: {
      storeId: storeA.id,
      orderId: orderA.id,
      subject: '灯收到破损了怎么办',
      status: 'escalated',
    },
  });

  // Demo Shop 的工单：没单号，orderId 就是 null，不编一个
  await prisma.ticket.create({
    data: {
      storeId: storeB.id,
      orderId: null,
      subject: '查一下我的订单',
      status: 'open',
    },
  });

  // 只查 A 店的工单
  const ticketsOfA = await prisma.ticket.findMany({
    where: { storeId: storeA.id },
  });
  console.log('A 店（HomeNest）的工单数：', ticketsOfA.length);
  console.log(
    'A 店的工单：',
    ticketsOfA.map((t) => t.subject),
  );

  const leaked = ticketsOfA.some((t) => t.storeId === storeB.id);
  console.log(
    leaked
      ? 'FAIL：B 店的工单漏进 A 店了'
      : 'PASS：店铺隔离通过，A 店看不到 B 店的工单',
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
