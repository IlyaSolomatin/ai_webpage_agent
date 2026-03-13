"use client";
import Chat from '@/components/Chat';
import { AgentTarget } from '@/components/AgentTarget';
import { useState } from 'react';

function Counter() {
  const [n, setN] = useState(0);
  return (
    <div className="card col">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div className="label">Counter</div>
        <AgentTarget meta={{ role: 'text', label: 'counter value' }}>
          <div>{n}</div>
        </AgentTarget>
      </div>
      <div className="actions">
        <AgentTarget meta={{ role: 'button', label: 'increment' }}>
          <button className="btn" type="button" onClick={() => setN((x) => x + 1)}>Increment</button>
        </AgentTarget>
        <AgentTarget meta={{ role: 'button', label: 'decrement' }}>
          <button className="btn secondary" type="button" onClick={() => setN((x) => x - 1)}>Decrement</button>
        </AgentTarget>
        <AgentTarget meta={{ role: 'button', label: 'reset' }}>
          <button className="btn ghost" type="button" onClick={() => setN(0)}>Reset</button>
        </AgentTarget>
      </div>
    </div>
  );
}

function DemoForm() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [plan, setPlan] = useState('basic');
  const [agree, setAgree] = useState(false);
  const [submitted, setSubmitted] = useState<string | null>(null);
  return (
    <AgentTarget meta={{ role: 'form', label: 'signup form' }}>
      <form className="card col" onSubmit={(e) => { e.preventDefault(); if (!agree) { setSubmitted('Please agree to terms'); return; } setSubmitted(`${name} <${email}> (${plan}) ✓`); }}>
      <div className="label">Signup form</div>
      <div className="col">
        <label className="col">
          <span className="label">Name</span>
          <AgentTarget meta={{ role: 'input', label: 'name' }}>
            <input className="input" placeholder="Jane Doe" value={name} onChange={(e) => setName(e.target.value)} />
          </AgentTarget>
        </label>
        <label className="col">
          <span className="label">Email</span>
          <AgentTarget meta={{ role: 'input', label: 'email' }}>
            <input className="input" placeholder="jane@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          </AgentTarget>
        </label>
        <label className="col">
          <span className="label">Plan</span>
          <AgentTarget meta={{ role: 'select', label: 'plan' }}>
            <select className="input" value={plan} onChange={(e) => setPlan(e.target.value)}>
              <option value="basic">Basic</option>
              <option value="pro">Pro</option>
              <option value="enterprise">Enterprise</option>
            </select>
          </AgentTarget>
        </label>
        <label className="row">
          <AgentTarget meta={{ role: 'checkbox', label: 'agree to terms' }}>
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          </AgentTarget>
          <span className="label">Agree to terms</span>
        </label>
        <AgentTarget meta={{ role: 'button', label: 'submit' }}>
          <button className="btn" type="submit">Submit</button>
        </AgentTarget>
      </div>
      <div className="label">Status</div>
      <AgentTarget meta={{ role: 'text', label: 'submission status' }}>
        <div>{submitted ?? 'Not submitted'}</div></AgentTarget>
      </form>
    </AgentTarget>
  );
}

function ListDemo() {
  const [items, setItems] = useState<string[]>(['Alpha', 'Beta', 'Gamma']);
  const [input, setInput] = useState('');
  return (
    <div className="card col">
      <div className="label">List</div>
      <ul className="list">
        {items.map((it, i) => (
          <li key={i}>{it}</li>
        ))}
      </ul>
      <div className="row">
        <AgentTarget meta={{ role: 'input', label: 'new item' }}>
          <input className="input" placeholder="Add item" value={input} onChange={(e) => setInput(e.target.value)} />
        </AgentTarget>
        <AgentTarget meta={{ role: 'button', label: 'add item' }}>
          <button className="btn" type="button" onClick={() => { if (input.trim()) { setItems((s) => [...s, input.trim()]); setInput(''); } }}>Add</button>
        </AgentTarget>
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <div className="container">
      <Chat />
      <div className="col">
        <DemoForm />
        <Counter />
        <ListDemo />
      </div>
    </div>
  );
}


