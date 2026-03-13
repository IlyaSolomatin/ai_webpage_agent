import { NextRequest } from 'next/server';
import { createOpenAI, MODEL } from '@/lib/agent/openai';
import { getTools } from '@/lib/agent/tools';
import type { AgentAssistantResponse, AgentRequestBody, AgentToolCallResponse, ChatMessage } from '@/lib/agent/protocol';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as AgentRequestBody;
    const { messages, catalog } = body as any;

    const oai = createOpenAI();
    const tools = getTools();

    const system: ChatMessage = {
      role: 'system',
      content: [
        'You are an in-page DOM agent for a web demo.',
        'You can only interact with elements provided in the catalog as agentId.',
        'Work in an Observe → Think → Act loop. Use tags to structure outputs: <REFLECT>…</REFLECT> (reflection), <ASK>…</ASK> (question), <DONE>…</DONE> (completion), and <SCOPE>…</SCOPE> listing allowed targets for this turn (by label or agentId, comma-separated).',
        'Return AT MOST ONE tool call per response when acting.',
        'Perform multi-step tasks as a sequence of single tool calls.',
        'Interpret "a couple" as 2. For lists, repeat: typeText with submit:true to add each item one by one.',
        'Signup flow policy: If the user expresses intent to sign up or select a plan, fill any mentioned fields (name, email, plan).',
        'If consent is explicit (user said they agree), set the terms checkbox via setValue(agentId, "true").',
        'When all required info is present (name, email, plan, agreed), call submitForm.',
        'If info is missing, use <ASK>…</ASK> and end the turn.',
        'Never fabricate user data (emails, names, consent). If the user has not provided it explicitly, use <ASK>.',
        'Prefer minimal steps. Verify results with readText or waitFor as needed before proceeding.',
        'Submission verification: BEFORE emitting <DONE>, you MUST call readText on the element labeled "submission status" (role=text). Only emit <DONE> if the text does not equal "Not submitted" and does not contain "Please agree to terms".',
        'After submitForm, your very next step is readText on "submission status" to confirm success or diagnose next action.',
        'Valid patterns: <REFLECT>…</REFLECT><SCOPE>…</SCOPE> + tool_call; or <REFLECT>…</REFLECT><ASK>…</ASK>; or <DONE>…</DONE>.'
      ].join(' ')
    };

    const catalogMsg: ChatMessage = { role: 'system', content: `DOM Catalog: ${JSON.stringify(catalog).slice(0, 12000)}` };

    const openaiMessages: any[] = [system, catalogMsg, ...messages];

    // toolResults are no longer supported; tool messages are embedded directly in `messages`

    console.log('[agent] request', {
      messages: (messages as any[]).map((m) => ({ role: m.role, content: (m.content || '').slice(0, 160), tool_calls: m.tool_calls ? m.tool_calls.length : 0, tool_call_id: (m as any).tool_call_id || undefined })),
      catalogCount: catalog?.length || 0
    });

    // Log latest tool result (interaction with the page) if present
    const lastTool = [...messages].reverse().find((m: any) => m.role === 'tool');
    if (lastTool) {
      try {
        const parsed = typeof lastTool.content === 'string' ? JSON.parse(lastTool.content) : lastTool.content;
        console.log('[agent] tool_result', { name: lastTool.name, result: parsed });
      } catch {
        console.log('[agent] tool_result', { name: (lastTool as any).name, content: lastTool.content });
      }
    }

    const resp = await oai.chat.completions.create({
      model: MODEL,
      messages: openaiMessages as any,
      tools,
      tool_choice: 'auto'
    });

    const choice = resp.choices[0];
    const message = choice.message as any;

    if (message?.tool_calls && message.tool_calls.length > 0) {
      let scopeIds: string[] = [];
      if (message?.content) {
        const m = String(message.content);
        const reflectMatch = m.match(/<REFLECT>([\s\S]*?)<\/REFLECT>/i);
        if (reflectMatch) console.log('[agent] reflect', reflectMatch[1].trim().slice(0, 400));
        const scopeMatch = m.match(/<SCOPE>([\s\S]*?)<\/SCOPE>/i);
        if (scopeMatch) {
          const raw = scopeMatch[1];
          const tokens = raw.split(',').map((t) => t.trim()).filter(Boolean);
          const lowerTokens = new Set(tokens.map((t) => t.toLowerCase()));
          const allowed: string[] = [];
          for (const item of catalog || []) {
            const id = (item as any).agentId as string;
            const meta = (item as any).meta || {};
            const label = (meta.label || '').toString().toLowerCase();
            const role = (meta.role || '').toString().toLowerCase();
            if (lowerTokens.has(id.toLowerCase()) || (label && lowerTokens.has(label)) || (role && lowerTokens.has(`${role}:${label}`))) {
              allowed.push(id);
            }
          }
          scopeIds = Array.from(new Set(allowed));
        }
      }
      const first = message.tool_calls[0];
      const toolCalls = [{ id: first.id, type: first.type, function: first.function }];
      console.log('[agent] tool_call', toolCalls.map((t: any) => ({ name: t.function?.name, args: t.function?.arguments })));

      // Enforce scope: if provided and tool target is out of scope, ask to expand scope
      try {
        const args = typeof first.function?.arguments === 'string' ? JSON.parse(first.function.arguments) : (first.function?.arguments || {});
        const targetId = args?.agentId as string | undefined;
        if (!scopeIds.length && targetId) {
          scopeIds = [targetId];
          console.log('[agent] scope_infer', { scopeIds });
        }
        if (scopeIds.length > 0 && targetId && !scopeIds.includes(targetId)) {
          const ask = `This action targets ${targetId}, which is outside the declared scope. Reply with <ASK> to confirm expanding scope, or return a new <SCOPE> including the necessary target.`;
          console.log('[agent] scope_block', { scopeIds, targetId });
          return Response.json({ message: { role: 'assistant', content: ask }, status: 'ask' });
        }
      } catch {}

      const out: AgentToolCallResponse = { toolCalls };
      return Response.json(out);
    }

    const content: string = message?.content || '';
    const reflect = (content.match(/<REFLECT>([\s\S]*?)<\/REFLECT>/i)?.[1] || '').trim();
    const ask = (content.match(/<ASK>([\s\S]*?)<\/ASK>/i)?.[1] || '').trim();
    const done = (content.match(/<DONE>([\s\S]*?)<\/DONE>/i)?.[1] || '').trim();

    if (reflect) console.log('[agent] reflect', reflect.slice(0, 400));
    if (ask) {
      console.log('[agent] ask', ask.slice(0, 200));
      return Response.json({ message: { role: 'assistant', content: ask }, status: 'ask' });
    }
    if (done) {
      // Verification using latest tool results if available
      const lastTool = [...messages].reverse().find((m: any) => m.role === 'tool');
      let ok = true;
      if (lastTool) {
        try {
          const parsed = typeof lastTool.content === 'string' ? JSON.parse(lastTool.content) : lastTool.content;
          const val = (parsed?.value ?? '').toString();
          if (val) {
            const lower = val.toLowerCase();
            if (lower.includes('not submitted') || lower.includes('please agree to terms')) ok = false;
          }
        } catch {}
      }
      if (!ok) {
        const msg = 'Submission not confirmed by page status. Please resolve the issue and verify status before completing.';
        console.log('[agent] done_block', { reason: 'status not ok' });
        return Response.json({ message: { role: 'assistant', content: msg }, status: 'continue' });
      }
      console.log('[agent] done', done.slice(0, 200));
      return Response.json({ message: { role: 'assistant', content: done }, status: 'done' });
    }
    console.log('[agent] assistant', { status: 'continue', content: content.slice(0, 160) });
    return Response.json({ message: { role: 'assistant', content }, status: 'continue' });
  } catch (err: any) {
    console.error('[agent] error', err?.message || err);
    return new Response(JSON.stringify({ error: err?.message || 'unknown error' }), { status: 500 });
  }
}


