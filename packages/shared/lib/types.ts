export interface ChatHistoryResponse {
  url: string;
  chatHistory: {
    messages: ChatMessage[];
    queries: string[];
  };
}

export interface JinaAIResponse extends ChatHistoryResponse {
  answer?: string;
  links_summary?: string[];
  content?: string;
  title?: string;
}

export interface AnthropicRequestBody {
  model: string;
  max_tokens: number;
  system: Array<{ type: string; text: string; cache_control?: { type: string } }>;
  messages: Array<{
    role: 'user' | 'assistant';
    content: string;
  }>;
  metadata?: {
    sessionId?: string;
    type: 'page_query' | 'history_search' | 'page_summary' | 'generate_queries';
    chatHistoryId?: string;
  };
}

export interface BaseItem {
  id?: string;
  createdAt: number;
  updatedAt: number;
}

export interface ChatMessageContent {
  type: 'user' | 'ai';
  content: string;
}

export interface ChatMessage extends BaseItem, ChatMessageContent {}

export interface URLHistoryItem extends BaseItem {
  url: string;
  vectorizedSummary: number[]; // This will be implemented later
}

export interface ChatHistoryItemContent {
  messages: ChatMessage[];
  queries: string[];
}

export interface ChatHistoryItem extends BaseItem, ChatHistoryItemContent {}
