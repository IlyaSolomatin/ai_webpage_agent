"use client";
import { useCallback, useRef, useState } from 'react';
import { buildDomCatalog } from '@/lib/agent/domCatalog';
import { executor } from '@/lib/agent/executor';
import type { ChatMessage, ToolResult } from '@/lib/agent/protocol';

type SendOptions = { maxSteps?: number };

export function useAgentRuntime() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const ctrlRef = useRef<AbortController | null>(null);

  const append = useCallback((m: ChatMessage) => setMessages((s) => [...s, m]), []);

  const reset = useCallback(() => {
    setMessages([]);
  }, []);

  const stop = useCallback(() => {
    ctrlRef.current?.abort();
  }, []);

  const send = useCallback(async (text: string, opts?: SendOptions) => {
    if (!text.trim()) return;
    setBusy(true);
    const user: ChatMessage = { role: 'user', content: text };
    setMessages((s) => [...s, user]);

    const maxSteps = Math.min(Math.max(opts?.maxSteps ?? 12, 1), 24);
    let step = 0;
    let workingMessages: ChatMessage[] = [...messages, user];
    let lastToolResults: ToolResult[] | undefined;
    let currentScope: Set<string> = new Set();

    function latestUserEmail(msgs: ChatMessage[]): string | undefined {
      const emailRe = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
      for (let i = msgs.length - 1; i >= 0; i--) {
        const m = msgs[i];
        if (m.role !== 'user') continue;
        const match = (m.content || '').match(emailRe);
        if (match) return match[0];
      }
      return undefined;
    }

    function userConsented(msgs: ChatMessage[]): boolean {
      const agreeRe = /(i\s+agree|agree\s+to\s+terms|yes,?\s*i\s+agree)/i;
      for (let i = msgs.length - 1; i >= 0; i--) {
        const m = msgs[i];
        if (m.role !== 'user') continue;
        if (agreeRe.test(m.content || '')) return true;
      }
      return false;
    }

    function getElMeta(agentId: string): { role?: string; label?: string; type?: string } {
      const el = document.querySelector(`[data-agent-id="${agentId}"]`) as HTMLElement | null;
      if (!el) return {};
      let meta: any = {};
      const raw = el.getAttribute('data-agent-meta');
      try { meta = raw ? JSON.parse(raw) : {}; } catch {}
      const type = (el as HTMLInputElement).type || undefined;
      return { role: meta?.role, label: meta?.label, type };
    }

    function isEmailField(agentId: string): boolean {
      const m = getElMeta(agentId);
      if (!m) return false;
      if ((m.label || '').toLowerCase().includes('email')) return true;
      if ((m.type || '').toLowerCase() === 'email') return true;
      return false;
    }

    function isConsentField(agentId: string): boolean {
      const m = getElMeta(agentId);
      if (!m) return false;
      const label = (m.label || '').toLowerCase();
      return label.includes('agree') || label.includes('terms');
    }

    while (step < maxSteps) {
      step++;
      const catalog = buildDomCatalog();
      const resp = await fetch('/api/agent', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ messages: workingMessages, catalog })
      });
      const data = await resp.json();
      if (data.toolCalls) {
        const toolCalls = data.toolCalls as Array<{ id: string; function: { name: string; arguments: any } }>;
        const tc = toolCalls[0];
        const assistantMsg: ChatMessage = { role: 'assistant', content: '', tool_calls: [tc] as any };
        workingMessages = [...workingMessages, assistantMsg];
        // Update scope from last assistant content if present
        const lastAssistant = [...workingMessages].reverse().find((m) => m.role === 'assistant' && typeof m.content === 'string');
        if (lastAssistant && lastAssistant.content) {
          const m = lastAssistant.content;
          const match = m.match(/<SCOPE>([\s\S]*?)<\/SCOPE>/i);
          currentScope = new Set();
          if (match) {
            match[1].split(',').map((t) => t.trim()).filter(Boolean).forEach((t) => currentScope.add(t));
          }
        }
        const { name, arguments: rawArgs } = tc.function as any;
        const args = typeof rawArgs === 'string' ? JSON.parse(rawArgs) : rawArgs || {};
        // Local scope enforcement: block actions that target out-of-scope agentIds when a scope is present
        if (args?.agentId && currentScope.size > 0 && !currentScope.has(args.agentId)) {
          const askTxt = `This action targets ${args.agentId}, which is outside the current scope. Should I expand scope to include it?`;
          const askMsg: ChatMessage = { role: 'assistant', content: askTxt };
          setMessages((s) => [...s, askMsg]);
          break;
        }
        let output: any = { ok: false, observation: 'not executed' };
        try {
          switch (name) {
            case 'click':
              output = await executor.click(args.agentId);
              break;
            case 'focus':
              output = await executor.focus(args.agentId);
              break;
            case 'blur':
              output = await executor.blur(args.agentId);
              break;
            case 'scrollIntoView':
              output = await executor.scrollIntoView(args.agentId);
              break;
            case 'typeText': {
              if (isEmailField(args.agentId)) {
                const email = latestUserEmail(workingMessages);
                if (!email || String(args.text || '').trim().toLowerCase() !== email.toLowerCase()) {
                  output = { ok: false, observation: 'blocked: need user email' };
                  break;
                }
              }
              output = await executor.typeText(args.agentId, args.text, args.submit);
              break;
            }
            case 'setValue': {
              if (isConsentField(args.agentId)) {
                if (!userConsented(workingMessages)) {
                  output = { ok: false, observation: 'blocked: need explicit user consent' };
                  break;
                }
              }
              output = await executor.setValue(args.agentId, args.value);
              break;
            }
            case 'selectOption':
              output = await executor.selectOption(args.agentId, args.value);
              break;
            case 'readText':
              output = await executor.readText(args.agentId);
              break;
            case 'waitFor':
              output = await executor.waitFor(args.agentId, args.state);
              break;
            case 'submitForm':
              output = await executor.submitForm(args.agentId);
              break;
            default:
              output = { ok: false, observation: `unknown tool: ${name}` };
          }
        } catch (e: any) {
          output = { ok: false, observation: e?.message || 'error' };
        }
        const result: ToolResult = { tool_call_id: tc.id, name, result: output };
        const toolMsg: ChatMessage = { role: 'tool', tool_call_id: result.tool_call_id, name: result.name, content: JSON.stringify(result.result) } as any;
        setMessages((s) => [...s, assistantMsg, toolMsg]);
        workingMessages = [...workingMessages, toolMsg];

        // If a sensitive action was blocked, surface an explicit ASK and stop loop
        try {
          const parsed = typeof toolMsg.content === 'string' ? JSON.parse(toolMsg.content) : toolMsg.content;
          const obs = String(parsed?.observation || '').toLowerCase();
          if (obs.startsWith('blocked:')) {
            let askText = 'I need your input to proceed.';
            if (obs.includes('user email')) askText = 'What is your email address?';
            if (obs.includes('explicit user consent')) askText = 'Do you agree to the terms? (please say: I agree)';
            const askMsg: ChatMessage = { role: 'assistant', content: askText };
            setMessages((s) => [...s, askMsg]);
            break;
          }
        } catch {}

        continue;
      }
      if (data.status === 'done') {
        const msg = data.message as ChatMessage;
        setMessages((s) => [...s, msg]);
        break;
      }
      if (data.status === 'ask') {
        const msg = data.message as ChatMessage;
        workingMessages = [...workingMessages, msg];
        setMessages((s) => [...s, msg]);
        break;
      }
      if (data.status === 'continue') {
        const msg = data.message as ChatMessage;
        workingMessages = [...workingMessages, msg];
        // don't append reflect-only messages to chat; auto-continue
        await new Promise((r) => setTimeout(r, 60));
        continue;
      }
      break;
    }

    if (step >= maxSteps) {
      setMessages((s) => [...s, { role: 'assistant', content: 'I reached my step limit. Would you like me to continue?' } as any]);
    }
    setBusy(false);
  }, [messages]);

  return { messages, busy, send, reset, stop };
}


