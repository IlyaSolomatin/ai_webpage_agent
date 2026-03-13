export type Role = 'system' | 'user' | 'assistant' | 'tool';

export interface ChatMessage {
  role: Role;
  content: string;
  name?: string;
  tool_call_id?: string;
  tool_calls?: ToolCall[];
}

export interface ToolCallArgument<T = any> {
  name: string;
  arguments: T;
}

export interface ToolCall {
  id: string;
  type: 'function';
  function: ToolCallArgument;
}

export interface ToolResult {
  tool_call_id: string;
  name: string;
  result: unknown;
}

export interface CatalogItemMeta {
  role?: string;
  tag?: string;
  text?: string;
  placeholder?: string;
  ariaLabel?: string;
  name?: string;
  value?: string;
  href?: string;
  disabled?: boolean;
  visible?: boolean;
}

export interface CatalogItem {
  agentId: string;
  meta: CatalogItemMeta;
}

export interface AgentRequestBody {
  messages: ChatMessage[];
  catalog: CatalogItem[];
  toolResults?: ToolResult[];
}

export interface AgentToolCallResponse {
  toolCalls: ToolCall[];
}

export interface AgentAssistantResponse {
  message: ChatMessage;
  status: 'done';
}


