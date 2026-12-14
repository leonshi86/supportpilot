// app/dashboard/page.tsx：运营 dashboard 第 1 屏（12-09）
// 只做两张表，不做统计卡片（按提速清单，卡片先砍掉）。
// 数据直接读数据库的 Ticket 表：
//   ① 需要人工处理的工单：status = 'escalated' 的，
//      也就是聊天里查不到、转人工的那几句；
//   ② 全部工单：所有店铺的工单，带店铺名和状态。
// 这是服务端组件（没有 'use client'）：打开页面时在服务器上查库，
// 不用 useState，页面本身不用写交互。
// 注意：对话本身现在没有存表——聊天框里说的话只进了 AI，没写数据库。
// 所以第一屏先看工单；对话存表以后再加，不在今天的范围里。

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// 每次打开都重新查库，不然部署后看到的还是旧数据。
export const dynamic = 'force-dynamic';

type TicketRow = {
  id: string;
  subject: string;
  status: string;
  createdAt: Date;
  orderId: string | null;
  store: { name: string };
};

function statusText(status: string): string {
  if (status === 'escalated') return '待人工';
  if (status === 'open') return '待处理';
  if (status === 'waiting_customer') return '等顾客';
  if (status === 'resolved') return '已解决';
  return status;
}

function TicketTable({
  title,
  tickets,
  emptyText,
}: {
  title: string;
  tickets: TicketRow[];
  emptyText: string;
}) {
  return (
    <section style={{ marginTop: 32 }}>
      <h2>{title}</h2>
      {tickets.length === 0 ? (
        <p style={{ color: '#666' }}>{emptyText}</p>
      ) : (
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead>
            <tr style={{ textAlign: 'left', borderBottom: '1px solid #ddd' }}>
              <th style={{ padding: '8px 4px' }}>工单</th>
              <th style={{ padding: '8px 4px' }}>店铺</th>
              <th style={{ padding: '8px 4px' }}>状态</th>
              <th style={{ padding: '8px 4px' }}>单号</th>
              <th style={{ padding: '8px 4px' }}>时间</th>
            </tr>
          </thead>
          <tbody>
            {tickets.map((t) => (
              <tr key={t.id} style={{ borderBottom: '1px solid #eee' }}>
                <td style={{ padding: '8px 4px' }}>{t.subject}</td>
                <td style={{ padding: '8px 4px' }}>{t.store.name}</td>
                <td style={{ padding: '8px 4px' }}>{statusText(t.status)}</td>
                <td style={{ padding: '8px 4px' }}>{t.orderId ?? '无单号'}</td>
                <td style={{ padding: '8px 4px' }}>{t.createdAt.toLocaleString('zh-CN')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export default async function DashboardPage() {
  const escalated = await prisma.ticket.findMany({
    where: { status: 'escalated' },
    include: { store: true },
    orderBy: { createdAt: 'desc' },
  });
  const all = await prisma.ticket.findMany({
    include: { store: true },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });

  return (
    <main style={{ maxWidth: 720, margin: '40px auto', padding: '0 16px', fontFamily: 'sans-serif' }}>
      <h1>SupportPilot 运营后台</h1>
      <p style={{ color: '#666' }}>第一屏只看工单：上面是等人工处理的，下面是全部工单。统计卡片还没做。</p>
      <TicketTable
        title="需要人工处理"
        tickets={escalated}
        emptyText="现在没有待人工的工单——去聊天框问一句知识库没有的问题（比如“灯防水吗？”），就会建一张进来。"
      />
      <TicketTable
        title="全部工单（最近 20 张）"
        tickets={all}
        emptyText="库里还没有工单：先在项目根目录跑 node prisma/seed-tenancy.mjs，看到 PASS 再刷新。"
      />
    </main>
  );
}
