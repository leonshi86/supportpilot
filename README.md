# SupportPilot

AI customer support for small cross-border e-commerce stores, built around one rule: **when the answer is not in the store's knowledge base, the assistant says so and escalates to a human instead of inventing one.**

> Status: working local prototype, verified with a real AI model on 2026-12-17. Live deployment is the next step; there is no public demo URL yet.

## What it does

- **Multi-tenant by store.** Every product, order, ticket, and knowledge article carries a `storeId`, and every query is scoped with `where: { storeId }`. One store's knowledge can never enter another store's candidate pool.
- **Knowledge-base-grounded answers.** Before the model sees a question, the server searches that store's `KnowledgeArticle` rows by keyword score and passes only the matched articles (top 2) into the system prompt. The model answers from those articles, not from its own knowledge.
- **Escalation instead of hallucination.** If no article matches, the assistant replies that it has no confirmed answer, says the question is being handed to a human, and creates an `escalated` ticket whose subject is the customer's original question.
- **Operator dashboard.** `/dashboard` is a Next.js Server Component: it queries tickets on the server at request time and renders two tables — tickets needing a human (`escalated`) and all tickets. No client state is needed because the page has no in-browser interaction; a refresh re-queries the database.
- **Demo mode.** With no API key configured, the chat still runs: answers come directly from the matched knowledge article, and unmatched questions follow the same escalate-and-create-ticket path. The response is marked with an `X-Demo-Mode: 1` header.

## How a question flows

1. `POST /api/chat` receives the conversation and takes the latest customer message.
2. The server resolves the store and runs `findArticles(storeId, question)`: keyword scoring over that store's articles only, score > 0, top 2.
3. If nothing matched, an `escalated` ticket is created (`orderId: null`) before answering.
4. The matched articles (or an explicit "nothing found" note) are placed in the system prompt with fixed guardrails: never invent an order status, ask for an order number before any order lookup, and say "I don't have a confirmed answer" plus escalate when the knowledge base has nothing.
5. The model reply is streamed back as plain text. In demo mode the matched article's answer is returned directly.

## Tech stack

- TypeScript, Next.js (App Router), React
- Prisma ORM with SQLite for local development
- An OpenAI-compatible chat API (Moonshot Kimi in the current setup), streamed responses

## Run it locally

```bash
npm install
npx prisma db push
node prisma/seed-tenancy.mjs   # creates the demo stores; prints a store-isolation PASS
node prisma/seed-kb.mjs        # seeds HomeNest (5 articles) + Demo Shop (1 article)
npm run dev
```

Seed order matters: `seed-kb.mjs` looks up the stores that `seed-tenancy.mjs` creates, and re-running `seed-tenancy.mjs` clears the database, so re-run `seed-kb.mjs` after it.

Optional, for real model answers instead of demo mode — create `.env.local`:

```bash
MOONSHOT_API_KEY=sk-your-key
```

Then open `http://localhost:3000` for the chat and `http://localhost:3000/dashboard` for the ticket dashboard.

## Guardrail tests

Verified manually against a real AI model on 2026-12-17 — 12 of 12 passed:

| Group | Cases | Result |
| --- | --- | --- |
| A. In the knowledge base | Microwave-safe mug, returns policy, damaged lamp | Answered correctly; damaged-item case asked for order number + photo and escalated verbally |
| B. Not in the knowledge base | Waterproofing, dishwasher safety, shipping time to Germany, warranty years, 20% discount code | All five: no invented answer, escalated, ticket created |
| C. Isolation & order guardrails | Another store's wholesale price, order lookup with no order number, fake order number `FAKE-9999`, address change | Wholesale price not visible across stores (escalated + ticket); asked for order number; no invented tracking status; collected details and escalated verbally without promising success |

The six questions with no matching article (B group + the cross-store wholesale question) created exactly six new `escalated` tickets, confirmed in the dashboard count before and after.

## Known limitations

- **Verbal escalation does not always create a ticket.** A ticket is auto-created only when no article matches. When an article matches but the case still needs a human (damaged item, fake order number, address change), the assistant says it is escalating but no ticket row is written yet. This is the next guardrail fix.
- **Retrieval is keyword scoring, not semantic search.** A question containing a keyword can match an article that is about something else. Embeddings-based retrieval is a planned upgrade.
- **The store is currently resolved from a fixed demo domain** in the chat route, not from login or request host. Auth and per-store routing come with deployment.
- **SQLite is for local development.** The deployment step moves to PostgreSQL.
- **Order lookup is prompt-guarded, not tool-backed yet.** The assistant is instructed to require an order number and never invent a status; a real order-lookup tool (order number + email) is planned.

## Roadmap

1. Deploy live (Vercel + PostgreSQL) with per-store routing.
2. Create tickets for matched-but-needs-a-human cases, not only for no-match cases.
3. Semantic retrieval over knowledge articles.
4. Tool-backed order lookup by order number + email.

---

## Loom outline (2 minutes, not recorded yet)

1. **0:00 — The problem (15s).** Small cross-border stores lose sales overnight across time zones; a generic chatbot that invents answers creates refunds and chargebacks. SupportPilot's rule: answer only from the store's own knowledge, or escalate.
2. **0:15 — Happy path (30s).** Ask "Can the ceramic mug go in the microwave?" — answered from the HomeNest knowledge base.
3. **0:45 — The guardrail (40s).** Ask "Is the lamp waterproof?" — not in the knowledge base, so it says it has no confirmed answer and escalates. Refresh `/dashboard`: a new escalated ticket is there, subject = the customer's question.
4. **1:25 — Isolation (20s).** Ask HomeNest about Demo Shop's wholesale price — it cannot see the other store's article, so it escalates instead of leaking it.
5. **1:45 — Honest close (15s).** Keyword retrieval today, semantic search next; verbal-only escalation for matched cases is a known gap being fixed next.
