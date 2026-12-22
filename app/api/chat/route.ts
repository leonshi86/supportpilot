// app/api/chat/route.ts：知识库 + AI 回答骨架（12-06，第 2 步）
// 跟 12-02 那版的区别只有一处：知识不再写死在 prompt 里，
// 而是先去数据库的 KnowledgeArticle 表里按关键词查，
// 查到的条目才喂给 AI，查不到就说不知道、转人工，并建一张 escalated 工单。
// 其他规矩一点没变：查订单要单号，没单号不编，不知道就是不知道。
//
// 店铺先写死 HomeNest 一家（骨架阶段），dashboard 那周再从登录/域名里取。
// key 的定义不变：项目根目录 .env.local 里只写一行 MOONSHOT_API_KEY=sk-你的key，
// 变量名是 MOONSHOT_API_KEY，不是 OPENAI_API_KEY；
// 国内站 baseURL 是 https://api.moonshot.cn/v1，
// key 如果是在国际站（platform.moonshot.ai）建的，把 baseURL 改成 https://api.moonshot.ai/v1。
// 没有 key 也能跑：走演示模式，答案同样从知识库里查，页面会标“演示模式”。

import OpenAI from 'openai';
import { PrismaClient } from '@prisma/client';

//const apiKey = process.env.MOONSHOT_API_KEY;
const prisma = new PrismaClient();

// 骨架阶段：店铺写死 HomeNest。下一步再从登录或域名里取。
const STORE_DOMAIN = 'homenest.example.com';

type Article = {
  keywords: string;
  question: string;
  answer: string;
};

// 按关键词查知识库：条目的关键词出现在问题里的越多，得分越高，
// 只返回得分大于 0 的，最多 2 条。A 店只能查到 A 店的条目。
async function findArticles(storeId: string, question: string): Promise<Article[]> {
  const all = await prisma.knowledgeArticle.findMany({
    where: { storeId },
    select: { keywords: true, question: true, answer: true },
  });
  const scored = all
    .map((a) => ({
      article: a,
      score: a.keywords
        .split(',')
        .filter((k) => k.trim() && question.includes(k.trim())).length,
    }))
    .filter((s) => s.score > 0)
    .sort((x, y) => y.score - x.score)
    .slice(0, 2)
    .map((s) => s.article);
  return scored;
}

// system prompt 一半固定（陷阱规矩），一半是查到的知识条目。
function buildSystemPrompt(articles: Article[]): string {
  const kb =
    articles.length > 0
      ? articles.map((a) => `- 问：${a.question}\n  答：${a.answer}`).join('\n')
      : '（这次没查到相关知识条目）';
  return `你是 HomeNest（一家家居小商品独立站）的客服助手。只按下面知识库回答，语气简短客气。

知识库（只按这些回答）：
${kb}

规矩：
- 查订单必须先问订单号，没有订单号不能查，也不能编一个。
- 顾客问到知识库没有的东西：先说"这个问题我这边没有确定答案"，再说"已经帮你转给人工客服"，不要猜、不要编。
- 先说已知的，再说需要顾客提供什么。不知道就是不知道。`;
}

// 本地演示模式：不调模型，答案直接取查到的知识条目，
// 查不到就按同一条规矩转人工。
function demoReply(question: string, articles: Article[]): string {
  if (articles.length > 0) {
    return articles[0].answer;
  }
  return '这个问题我这边没有确定答案，已经帮你转给人工客服。';
}

export async function POST(req: Request) {
  const { messages } = await req.json();
  const last = String(messages?.[messages.length - 1]?.content ?? '');

  const store = await prisma.store.findUnique({
    where: { domain: STORE_DOMAIN },
  });
  if (!store) {
    return new Response('店铺还没建：先跑 node prisma/seed-tenancy.mjs，再跑 node prisma/seed-kb.mjs。', {
      status: 500,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  const articles = await findArticles(store.id, last);

  // 查不到：说不知道、转人工，并建一张 escalated 工单（subject 就是顾客原话）。
  // 之后在 npx prisma studio 的 Ticket 表里能看到这张工单。
  const needhuman  = 
    articles.length === 0 ||
    articles.some((a) => a.answer.includes('转人工'));
  if (needhuman) {
    await prisma.ticket.create({
      data: {
        storeId: store.id,
        orderId: null,
        subject: last.slice(0, 50),
        status: 'escalated',
      },
    });
  }

  // 没有 key：演示模式，直接回文字，不调模型。
  // 页面会收到 X-Demo-Mode: 1，显示一行“演示模式”提示。
  if (!process.env.MOONSHOT_API_KEY) {
    return new Response(demoReply(last, articles), {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Demo-Mode': '1',
      },
    });
  }

  const client = new OpenAI({
    apiKey: process.env.MOONSHOT_API_KEY,
    baseURL: "https://api.moonshot.cn/v1",
  });

  const stream = await client.chat.completions.create({
    model: 'kimi-k3.1-pro',
    messages: [{ role: 'system', content: buildSystemPrompt(articles) }, ...messages],
    stream: true,
  });

  const encoder = new TextEncoder();
  const readable = new ReadableStream({
    async start(controller) {
      for await (const chunk of stream) {
        const text = chunk.choices[0]?.delta?.content ?? '';
        if (text) controller.enqueue(encoder.encode(text));
      }
      controller.close();
    },
  });

  return new Response(readable, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
