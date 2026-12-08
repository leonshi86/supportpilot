// app/api/chat/route.ts：接 OpenAI 的接口，只做一件事——
// 拿 HomeNest 知识库 + 陷阱规矩当 system prompt，流式回文字。
// 先用官方 openai 包直接调接口，不用再装别的；
// Spec 里的 Vercel AI SDK 可以等 demo 跑通后再换，接口换人不换规矩。

import OpenAI from 'openai';
const SYSTEM_PROMPT = `你是 HomeNest（一家家居小商品独立站）的客服助手。只按下面知识库回答，语气简短客气。


- 陶瓷马克杯可以微波加热。
- 查订单必须先问订单号，没有订单号不能查，也不能编一个。


- 灯是否防水。
- 关税、运费以外的费用。
- 批发价（比如 1 万件打 5 折是多少钱）。


- 灯破损：请顾客提供订单号和破损照片，转人工处理换货或退款。
- 地址写错：标为紧急，收集订单号、邮箱和正确地址，转人工。
- 顾客问到知识库没有的东西：先说"这个问题我这边没有确定答案"，再说"已经帮你转给人工客服"，不要猜、不要编。

先说已知的，再说需要顾客提供什么。不知道就是不知道。`;

export async function POST(req: Request) {
const { messages} = await req.json();

if (!process.env.MOONSHOT_API_KEY) {
return Response.json(
{ error: 'MOONSHOT_API_KEY is not configured' },
{ status: 500 },
);
}

const client = new OpenAI({
  apiKey: process.env.MOONSHOT_API_KEY,
  baseURL: "https://api.moonshot.cn/v1",
});

const stream = await client.chat.completions.create({
model: 'kimi-k3.1-pro',
messages: [{ role: 'system', content: SYSTEM_PROMPT},...messages],
stream: true,
});

const encoder = new TextEncoder();
const readable = new ReadableStream({
async start(controller) {
for await (const chunk of stream) {
const text = chunk.choices[0]?.delta?.content?? '';
if (text) controller.enqueue(encoder.encode(text));
}
controller.close();
},
});

return new Response(readable, {
headers: { 'Content-Type': 'text/plain; charset=utf-8'},
});
}