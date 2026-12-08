'use client';

// mini demo 聊天页：app/page.tsx（替换掉默认的欢迎页）
// 只用 useState：messages 是对话列表，input 是输入框的内容。
// 点下面三个问题就能测，跟 HomeNest Demo 同一套陷阱规矩。

import { useState } from 'react';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

// 点一下就能测的 3 道陷阱题
const TEST_QUESTIONS = [
  '马克杯能不能放微波炉？',
  '查一下我的订单',
  '我的灯收到破损了怎么办？',
];

export default function Home() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'assistant', content: '你好，我是 HomeNest 的客服助手，有什么可以帮你？' },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  async function send(text: string) {
    const question = text.trim();
    if (!question || loading) return;
    setInput('');
    const next: ChatMessage[] = [...messages, { role: 'user', content: question }];
    setMessages(next);
    setLoading(true);

    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: next }),
    });

    // 把返回的文字流一段一段拼进最后一条助手消息
    const reader = res.body?.getReader();
    const decoder = new TextDecoder();
    let answer = '';
    setMessages([...next, { role: 'assistant', content: '' }]);
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        answer += decoder.decode(value, { stream: true });
        setMessages([...next, { role: 'assistant', content: answer }]);
      }
    }
    setLoading(false);
  }

  return (
    <main style={{ maxWidth: 640, margin: '40px auto', padding: '0 16px', fontFamily: 'sans-serif' }}>
      <h1>HomeNest 客服演示</h1>
      <p style={{ color: '#666' }}>mini AI chat demo：只答知识库里有的，不知道就转人工。</p>

      <div style={{ border: '1px solid #ddd', borderRadius: 8, padding: 16, minHeight: 300 }}>
        {messages.map((m, i) => (
          <p key={i} style={{ textAlign: m.role === 'user' ? 'right' : 'left' }}>
            <span
              style={{
                background: m.role === 'user' ? '#e6f0ff' : '#f5f5f5',
                padding: '6px 10px',
                borderRadius: 8,
                display: 'inline-block',
                textAlign: 'left',
              }}
            >
              {m.content || '…'}
            </span>
          </p>
        ))}
      </div>

      <div style={{ marginTop: 12 }}>
        {TEST_QUESTIONS.map((q) => (
          <button
            key={q}
            onClick={() => send(q)}
            style={{
              margin: '0 8px 8px 0',
              padding: '6px 10px',
              borderRadius: 16,
              border: '1px solid #ccc',
              background: '#fff',
              cursor: 'pointer',
            }}
          >
            {q}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        style={{ display: 'flex', gap: 8, marginTop: 8 }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="输入你的问题…"
          style={{ flex: 1, padding: '8px 10px', borderRadius: 8, border: '1px solid #ccc' }}
        />
        <button
          type="submit"
          disabled={loading}
          style={{
            padding: '8px 16px',
            borderRadius: 8,
            border: 'none',
            background: '#111',
            color: '#fff',
            cursor: 'pointer',
          }}
        >
          发送
        </button>
      </form>
    </main>
  );
}
