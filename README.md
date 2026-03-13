# In-Page DOM-Manipulating AI Agent (Next.js + OpenAI)

## Setup

1. Create `.env.local`:

```
OPENAI_API_KEY=sk-...
# Optional
OPENAI_MODEL=gpt-4o-mini
```

2. Install and run:

```
npm install
npm run dev
```

Open http://localhost:3000

## How it works

- The chat sends your message and a DOM catalog to `/api/agent`.
- The server calls OpenAI with tool definitions.
- When the model returns tool calls, the client executes them on elements marked with `data-agent-id`.
- No browser permissions; actions stay within the page.

## Demo prompts

- Fill the signup form with a fake name and email, pick Pro, check terms, and submit.
- Increment the counter to 3, then reset it.
- Add items “Delta” and “Epsilon” to the list.
- Read the current submission status.

## Notes

- Only elements wrapped with `AgentTarget` are actionable.
- Step cap and input length limits are enforced client-side.

