"use client";
import { FormEvent, useRef, useState } from 'react';
import { useAgentRuntime } from '@/hooks/useAgentRuntime';

export default function Chat() {
  const { messages, busy, send, reset } = useAgentRuntime();
  const [text, setText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const t = text;
    setText('');
    await send(t);
    inputRef.current?.focus();
  }

  return (
    <div className="card chat">
      <div className="messages">
        {messages
          .filter((m) => (m.role === 'user' || m.role === 'assistant') && (m.content?.trim()?.length || 0) > 0)
          .filter((m) => !(m.role === 'assistant' && ( /<REFLECT>[\s\S]*<\/REFLECT>/i.test(m.content || '') || /<SCOPE>[\s\S]*<\/SCOPE>/i.test(m.content || '') )))
          .map((m, i) => (
            <div key={i} className={`message ${m.role}`}>{m.content}</div>
          ))}
      </div>
      <form className="composer" onSubmit={onSubmit}>
        <input ref={inputRef} className="input" placeholder="Ask the agent…" value={text} onChange={(e) => setText(e.target.value)} disabled={busy} />
        <button className="btn" type="submit" disabled={busy || !text.trim()}>Send</button>
        <button type="button" className="btn ghost" onClick={reset} disabled={busy}>Reset</button>
      </form>
    </div>
  );
}


