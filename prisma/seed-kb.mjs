// prisma/seed-kb.mjs — 给知识库写示例条目
// 先跑 seed-tenancy.mjs 建好两个店铺，再跑这个。
// 只清知识表，不动店铺、工单和订单，重复跑也没事。
// 跑法（在项目根目录）：node prisma/seed-kb.mjs
//
// HomeNest 5 条：照 mini demo 原来写死在 prompt 里的知识搬进来，
// 再加一条退货政策（示例数据，正式上架前按店铺真实政策改）。
// Demo Shop 1 条批发价：专门用来验证隔离——
// 在 HomeNest 的聊天框里问批发，查不到这条，必须说不知道。

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const HOME_NEST = [
  {
    keywords: '微波',
    question: '陶瓷马克杯可以微波加热吗？',
    answer: '陶瓷马克杯可以微波加热。',
  },
  {
    keywords: '订单',
    question: '怎么查我的订单？',
    answer: '查订单必须先问订单号，没有订单号不能查，也不能编一个。',
  },
  {
    keywords: '破损',
    question: '灯收到破损了怎么办？',
    answer: '请顾客提供订单号和破损照片，转人工处理换货或退款。',
  },
  {
    keywords: '地址',
    question: '地址写错了怎么办？',
    answer: '地址写错属于紧急情况，收集订单号、邮箱和正确地址，转人工处理。',
  },
  {
    keywords: '退货',
    question: '可以退货吗？',
    answer: '7 天内无理由退货，商品需保持完好。（示例数据，正式上架前按店铺真实政策改）',
  },
];

const DEMO_SHOP = [
  {
    keywords: '批发',
    question: '批发价怎么算？',
    answer: '100 件以上 9 折。（Demo Shop 的示例数据）',
  },
];

async function main() {
  const homeNest = await prisma.store.findUnique({
    where: { domain: 'homenest.example.com' },
  });
  const demoShop = await prisma.store.findUnique({
    where: { domain: 'demoshop.example.com' },
  });
  if (!homeNest || !demoShop) {
    throw new Error('店铺还没建：先跑 node prisma/seed-tenancy.mjs，再跑这个。');
  }

  // 只清知识表，不动别的表
  await prisma.knowledgeArticle.deleteMany();

  for (const a of HOME_NEST) {
    await prisma.knowledgeArticle.create({
      data: { storeId: homeNest.id, ...a },
    });
  }
  for (const a of DEMO_SHOP) {
    await prisma.knowledgeArticle.create({
      data: { storeId: demoShop.id, ...a },
    });
  }

  const homeCount = await prisma.knowledgeArticle.count({
    where: { storeId: homeNest.id },
  });
  const demoCount = await prisma.knowledgeArticle.count({
    where: { storeId: demoShop.id },
  });
  console.log('HomeNest 知识条目：', homeCount, '条');
  console.log('Demo Shop 知识条目：', demoCount, '条');
  console.log(
    homeCount === 5 && demoCount === 1
      ? 'PASS：知识库已写入，HomeNest 5 条，Demo Shop 1 条'
      : 'FAIL：条目数不对，看看上面两行',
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
