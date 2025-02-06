import type { AnthropicRequestBody, ChatHistoryResponse, ChatMessage, JinaAIResponse } from '@extension/shared';
import { getCurrentTabUrl, getStorageItem, makeAnthropicRequest, makeJinaRequest, makeOllamaRequest } from './apiUtils';
import { type ChatHistoryDBItem, chatHistoryStorage, type URLHistoryDBItem } from '@extension/storage';

// API Key Storage
let ANTHROPIC_API_KEY: string | undefined;
let JINA_API_KEY: string | undefined;
let OLLAMA_MODEL: string | undefined;
let USE_OLLAMA: boolean = false;
let currentPageContent: { [url: string]: string } = {};

// Session management
const urlSessions = new Map<string, string>();

function getOrCreateSessionId(url: string): string {
  if (!urlSessions.has(url)) {
    urlSessions.set(url, `session_${Date.now()}_${Math.random().toString(36).slice(2)}`);
  }
  return urlSessions.get(url)!;
}

chrome.storage.local.get(['anthropicApiKey', 'jinaApiKey', 'ollamaModel', 'useOllama'], result => {
  ANTHROPIC_API_KEY = result.anthropicApiKey;
  JINA_API_KEY = result.jinaApiKey;
  OLLAMA_MODEL = result.ollamaModel || 'mistral';
  USE_OLLAMA = result.useOllama || false;
});

chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'local') {
    if (changes.anthropicApiKey) {
      ANTHROPIC_API_KEY = changes.anthropicApiKey.newValue;
    }
    if (changes.jinaApiKey) {
      JINA_API_KEY = changes.jinaApiKey.newValue;
    }
    if (changes.ollamaModel) {
      OLLAMA_MODEL = changes.ollamaModel.newValue;
    }
    if (changes.useOllama) {
      USE_OLLAMA = changes.useOllama.newValue;
    }
  }
});

chrome.runtime.onInstalled.addListener(async () => {
  try {
    await chatHistoryStorage.init();
    console.log('IndexedDB initialized successfully');
  } catch (error) {
    console.error('Error initializing IndexedDB:', error);
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url) {
    delete currentPageContent[tab.url];
    urlSessions.delete(tab.url);
  }
});

chrome.tabs.onRemoved.addListener((tabId, removeInfo) => {
  // We don't have the URL here, so we'll need to clear all stored content
  currentPageContent = {};
  urlSessions.clear();
});

chrome.runtime.onMessage.addListener((request, _, sendResponse) => {
  if (request.action === 'processCurrentTab') {
    processCurrentTab().then(sendResponse);
    return true;
  } else if (request.action === 'processUserQuery') {
    const isHistorySearch = request.query.startsWith('/historysearch');
    const query = isHistorySearch ? request.query.slice('/historysearch'.length).trim() : request.query;
    processUserQuery(query, request.context, isHistorySearch).then(sendResponse);
    return true;
  } else if (request.action === 'generateQueries') {
    generateQueries(request.context).then(sendResponse);
    return true;
  }
});

async function processUserQuery(
  query: string,
  pageData: string,
  isHistorySearch: boolean = false,
): Promise<string | { error: string }> {
  try {
    if (USE_OLLAMA) {
      if (!OLLAMA_MODEL) {
        return { error: 'Please set your Ollama model in the extension settings.' };
      }

      let context: string;
      if (isHistorySearch) {
        const urlHistories = (await chatHistoryStorage.getURLHistory()) as URLHistoryDBItem[];
        if (urlHistories && Array.isArray(urlHistories) && urlHistories.length > 0) {
          context = urlHistories.map(history => `URL: ${history.url}\nSummary: ${history.summary}`).join('\n\n');
        } else {
          context = 'No history available';
        }
      } else {
        context = pageData;
        if (!context) {
          return { error: 'Page content not found. Please refresh the page and try again.' };
        }
      }

      const systemPrompt = isHistorySearch
        ? `You are an assistant that helps users find relevant web pages based on their query. You will be provided with a list of URLs and their summaries. Return only the URLs that are most relevant to the user's query, separated by newlines. Do not include any other text in your response.`
        : `You are a helpful assistant. Use the provided context to answer the user's query. Use bolding, headings/subheadings and separators where appropriate. Do not preface your reply with a description and do not repeat the user's question. When using mathematical expressions or formulas, wrap inline LaTeX in single dollar signs ($...$) and block LaTeX in double dollar signs ($$...$$).`;

      const messages = [
        { role: 'system', content: systemPrompt },
        { role: 'system', content: `Context: ${context}` },
        { role: 'user', content: `Query: ${query}` },
      ];

      const response = await makeOllamaRequest(OLLAMA_MODEL, messages);

      if (!isHistorySearch) {
        const url = await getCurrentTabUrl();
        let chatHistory = await chatHistoryStorage.getChatHistory(url);
        if (!chatHistory) {
          const newChatHistory: ChatHistoryDBItem = {
            id: url,
            sessionId: `session_${Date.now()}_${Math.random().toString(36).slice(2)}`,
            messages: [],
            queries: [],
            lastUpdated: Date.now(),
          };
          await chatHistoryStorage.setChatHistory(newChatHistory);
          chatHistory = newChatHistory;
        }

        const newUserMessage: ChatMessage = {
          type: 'user',
          content: query,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        const newAIMessage: ChatMessage = {
          type: 'ai',
          content: response.content,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        chatHistory.messages = [...chatHistory.messages, newUserMessage, newAIMessage];
        chatHistory.lastUpdated = Date.now();
        await chatHistoryStorage.setChatHistory(chatHistory);
      }

      return response.content;
    } else {
      ANTHROPIC_API_KEY = ANTHROPIC_API_KEY || (await getStorageItem('anthropicApiKey'));

      if (!ANTHROPIC_API_KEY) {
        return { error: 'Please set your Anthropic API key in the extension settings.' };
      }

      let context: string;
      const currentUrl = await getCurrentTabUrl();
      let chatHistory = await chatHistoryStorage.getChatHistory(currentUrl);

      // Only create a new sessionId if we don't have an existing chat history
      if (!chatHistory) {
        const newChatHistory: ChatHistoryDBItem = {
          id: currentUrl,
          sessionId: `session_${Date.now()}_${Math.random().toString(36).slice(2)}`,
          messages: [],
          queries: [],
          lastUpdated: Date.now(),
        };
        await chatHistoryStorage.setChatHistory(newChatHistory);
        chatHistory = newChatHistory;
      }

      if (isHistorySearch) {
        const urlHistories = (await chatHistoryStorage.getURLHistory()) as URLHistoryDBItem[];
        if (Array.isArray(urlHistories) && urlHistories.length > 0) {
          context = urlHistories.map(history => `URL: ${history.url}\nSummary: ${history.summary}`).join('\n\n');
        } else {
          context = 'No history available';
        }
      } else {
        context = pageData;
        if (!context) {
          return { error: 'Page content not found. Please refresh the page and try again.' };
        }
      }

      const requestBody: AnthropicRequestBody = {
        model: 'claude-3-5-haiku-20241022',
        max_tokens: 1000,
        system: [
          {
            type: 'text',
            text: isHistorySearch
              ? `You are an assistant that helps users find relevant web pages based on their query. You will be provided with a list of URLs and their summaries. Return only the URLs that are most relevant to the user's query, separated by newlines. Do not include any other text in your response.`
              : `You are a helpful assistant. Use the provided context to answer the user's query. Use bolding, headings/subheadings and separators where appropriate. Do not preface your reply with a description and do not repeat the user's question. When using mathematical expressions or formulas, wrap inline LaTeX in single dollar signs ($...$) and block LaTeX in double dollar signs ($$...$$).`,
          },
          {
            type: 'text',
            text: `Context: ${context}`,
            cache_control: { type: 'ephemeral' },
          },
        ],
        messages: [{ role: 'user', content: `Query: ${query}` }],
        metadata: {
          sessionId: chatHistory.sessionId,
          type: isHistorySearch ? 'history_search' : 'page_query',
          chatHistoryId: currentUrl,
        },
      };

      const data = await makeAnthropicRequest(ANTHROPIC_API_KEY, requestBody);
      const response = data.content[0].text;

      if (!isHistorySearch) {
        const newUserMessage: ChatMessage = {
          type: 'user',
          content: query,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        const newAIMessage: ChatMessage = {
          type: 'ai',
          content: response,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        chatHistory.messages = [...chatHistory.messages, newUserMessage, newAIMessage];
        chatHistory.lastUpdated = Date.now();
        await chatHistoryStorage.setChatHistory(chatHistory);
      }

      return response;
    }
  } catch (error) {
    console.error('An unexpected error occurred.', error);
    return { error: 'An error occurred while processing the query.' };
  }
}

async function processCurrentTab(): Promise<JinaAIResponse | ChatHistoryResponse | { error: string }> {
  try {
    const currentUrl = await getCurrentTabUrl();
    chrome.runtime.sendMessage({ type: 'LOADING_UPDATE', message: 'Processing current page...' });

    if (!currentUrl) {
      return { error: 'Unable to determine current URL' };
    }

    JINA_API_KEY = JINA_API_KEY || (await getStorageItem('jinaApiKey'));
    if (!JINA_API_KEY) {
      return { error: 'JinaAI API key is not set. Please go to the Settings page to set your API key.' };
    }

    chrome.runtime.sendMessage({ type: 'LOADING_UPDATE', message: 'Making Jina API request...' });
    const jinaResponse = await makeJinaRequest(JINA_API_KEY, currentUrl);

    // URL History - non-blocking I/O
    const hist = (await chatHistoryStorage.getURLHistory(currentUrl)) as URLHistoryDBItem;
    if (
      !hist ||
      !hist.summary ||
      !hist.summary.trim() ||
      hist.summary.includes("don't see any") ||
      hist.summary.includes('I apologize')
    ) {
      generateSummary(jinaResponse.content!).then(summary =>
        chatHistoryStorage.addURLVisit({ url: currentUrl, summary }),
      );
    } else {
      // Strictly updates access time
      chatHistoryStorage.addURLVisit({ url: currentUrl });
    }

    // ChatHistory - blocking I/O
    const existingChatHistory = await chatHistoryStorage.getChatHistory(currentUrl);
    if (existingChatHistory && existingChatHistory.id === currentUrl) {
      chrome.runtime.sendMessage({ type: 'LOADING_UPDATE', message: 'Loading existing chat history...' });

      if (!existingChatHistory.queries || existingChatHistory.queries.length !== 4) {
        chrome.runtime.sendMessage({ type: 'LOADING_UPDATE', message: 'Generating queries...' });
        const generatedQueries = await generateQueries(jinaResponse.content!);
        existingChatHistory.queries = generatedQueries;
        await chatHistoryStorage.setChatHistory(existingChatHistory);
      }

      return {
        ...jinaResponse,
        chatHistory: existingChatHistory,
      };
    } else {
      chrome.runtime.sendMessage({ type: 'LOADING_UPDATE', message: 'Generating initial queries...' });
      const initialQueries = await generateQueries(jinaResponse.content!);
      const sessionId = `session_${Date.now()}_${Math.random().toString(36).slice(2)}`;

      const newChatHistory: ChatHistoryDBItem = {
        id: currentUrl,
        sessionId,
        messages: [],
        queries: initialQueries,
        lastUpdated: Date.now(),
      };

      await chatHistoryStorage.setChatHistory(newChatHistory);

      return {
        ...jinaResponse,
        chatHistory: newChatHistory,
      };
    }
  } catch (error) {
    console.error('Error in processCurrentTab:', error);
    return { error: error instanceof Error ? error.message : 'An unexpected error occurred' };
  }
}

async function generateSummary(context: string): Promise<string> {
  try {
    ANTHROPIC_API_KEY = ANTHROPIC_API_KEY || (await getStorageItem('anthropicApiKey'));
    if (!ANTHROPIC_API_KEY) {
      throw new Error('Anthropic API key is not set.');
    }

    const currentUrl = await getCurrentTabUrl();
    let chatHistory = await chatHistoryStorage.getChatHistory(currentUrl);

    // Only create a new sessionId if we don't have an existing chat history
    if (!chatHistory) {
      chatHistory = {
        id: currentUrl,
        sessionId: `session_${Date.now()}_${Math.random().toString(36).slice(2)}`,
        messages: [],
        queries: [],
        lastUpdated: Date.now(),
      };
      // Save the new chat history immediately to ensure sessionId persistence
      await chatHistoryStorage.setChatHistory(chatHistory);
    }

    const requestBody: AnthropicRequestBody = {
      model: 'claude-3-5-haiku-20241022',
      max_tokens: 300,
      system: [
        {
          type: 'text',
          text: 'You are an AI assistant designed to create concise summaries of web page content.',
        },
        {
          type: 'text',
          text: `Context: ${context}`,
          cache_control: { type: 'ephemeral' },
        },
      ],
      messages: [
        {
          role: 'user',
          content:
            'Provide a concise summary of the main points from the given context. The summary should be about 2-3 sentences long.',
        },
      ],
      metadata: {
        sessionId: chatHistory.sessionId,
        type: 'page_summary',
        chatHistoryId: currentUrl,
      },
    };

    const data = await makeAnthropicRequest(ANTHROPIC_API_KEY, requestBody);
    return data.content[0].text.trim();
  } catch (error) {
    console.error('Error generating summary:', error);
    return '';
  }
}

async function generateQueries(context: string): Promise<string[]> {
  try {
    ANTHROPIC_API_KEY = ANTHROPIC_API_KEY || (await getStorageItem('anthropicApiKey'));
    if (!ANTHROPIC_API_KEY) {
      throw new Error('Anthropic API key is not set.');
    }

    const currentUrl = await getCurrentTabUrl();
    let chatHistory = await chatHistoryStorage.getChatHistory(currentUrl);

    // Only create a new sessionId if we don't have an existing chat history
    if (!chatHistory) {
      chatHistory = {
        id: currentUrl,
        sessionId: `session_${Date.now()}_${Math.random().toString(36).slice(2)}`,
        messages: [],
        queries: [],
        lastUpdated: Date.now(),
      };
      // Save the new chat history immediately to ensure sessionId persistence
      await chatHistoryStorage.setChatHistory(chatHistory);
    }

    const requestBody: AnthropicRequestBody = {
      model: 'claude-3-5-haiku-20241022',
      max_tokens: 300,
      system: [
        {
          type: 'text',
          text: `You are an AI assistant designed to generate insightful questions that a curious user might ask about given text content. Your task is to create questions that encourage summarization, distillation of key points, or inference from the context. The questions should be something a human would naturally ask to better understand or analyze the content.`,
        },
        {
          type: 'text',
          text: `Context: ${context}`,
          cache_control: { type: 'ephemeral' },
        },
      ],
      messages: [
        {
          role: 'user',
          content: `Based on the provided context, generate 4 dissimilar, insightful questions that a user might ask to better understand or analyze the content. The questions should solve for any of: summarization, distillation of key points, or inference. Provide only the questions, numbered 1-4, without any additional explanation or context.`,
        },
      ],
      metadata: {
        sessionId: chatHistory.sessionId,
        type: 'generate_queries',
        chatHistoryId: currentUrl,
      },
    };

    const data = await makeAnthropicRequest(ANTHROPIC_API_KEY, requestBody);
    const content = data.content[0].text.trim();
    const queries = content.split('\n').filter((line: string) => line.trim().match(/^\d+\./));
    return queries.map((query: string) => query.replace(/^\d+\.\s*/, '').trim());
  } catch (error) {
    console.error('Error generating queries:', error);
    return [];
  }
}
