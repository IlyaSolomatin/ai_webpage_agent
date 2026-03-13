"use client";
import { PropsWithChildren, ReactElement, cloneElement, isValidElement, useEffect, useId } from 'react';

type Meta = Record<string, any> | undefined;

export function AgentTarget({ children, id, meta }: PropsWithChildren<{ id?: string; meta?: Meta }>) {
  const auto = useId();
  const agentId = id ?? `a-${auto}`;

  useEffect(() => {
    const w = window as any;
    if (!w.__agentRegistry) w.__agentRegistry = new Map<string, any>();
    w.__agentRegistry.set(agentId, { meta });
    return () => w.__agentRegistry.delete(agentId);
  }, [agentId, meta]);

  if (isValidElement(children)) {
    const child = children as ReactElement<any>;
    return cloneElement(child, {
      ...(child.props || {}),
      'data-agent-id': agentId,
      'data-agent-meta': meta ? JSON.stringify(meta) : undefined
    });
  }
  return <span data-agent-id={agentId} data-agent-meta={meta ? JSON.stringify(meta) : undefined}>{children}</span>;
}


