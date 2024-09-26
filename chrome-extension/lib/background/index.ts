import type { AnthropicRequestBody, ChatHistoryResponse, ChatMessage, JinaAIResponse } from '@extension/shared';
import { getStorageItem, makeAnthropicRequest, makeJinaRequest } from './apiUtils';
import { type ChatHistoryDBItem, chatHistoryStorage } from '@extension/storage';

// API Key Storage
let ANTHROPIC_API_KEY: string | undefined;
let JINA_API_KEY: string | undefined;
let currentPageContent: { [url: string]: string } = {};

chrome.storage.local.get(['anthropicApiKey', 'jinaApiKey'], result => {
  ANTHROPIC_API_KEY = result.anthropicApiKey;
  JINA_API_KEY = result.jinaApiKey;
});

chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'local') {
    if (changes.anthropicApiKey) {
      ANTHROPIC_API_KEY = changes.anthropicApiKey.newValue;
    }
    if (changes.jinaApiKey) {
      JINA_API_KEY = changes.jinaApiKey.newValue;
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
  }
});

chrome.tabs.onRemoved.addListener((tabId, removeInfo) => {
  // We don't have the URL here, so we'll need to clear all stored content
  currentPageContent = {};
});

chrome.runtime.onMessage.addListener((request, _, sendResponse) => {
  if (request.action === 'processCurrentTab') {
    processCurrentTab().then(sendResponse);
    return true;
  } else if (request.action === 'processQuery') {
    processQuery(request.query, request.context).then(sendResponse);
    return true;
  } else if (request.action === 'generateQueries') {
    generateQueries(request.context).then(sendResponse);
    return true;
  }
});

async function processQuery(query: string, url: string): Promise<string | { error: string }> {
  try {
    ANTHROPIC_API_KEY = ANTHROPIC_API_KEY || (await getStorageItem('anthropicApiKey'));

    if (!ANTHROPIC_API_KEY) {
      return { error: 'Please set your Anthropic API key in the extension settings.' };
    }

    // Use the stored page content
    const pageContent = currentPageContent[url];
    if (!pageContent) {
      return { error: 'Page content not found. Please refresh the page and try again.' };
    }

    const requestBody: AnthropicRequestBody = {
      model: 'claude-3-5-sonnet-20240620',
      max_tokens: 1000,
      system: [
        {
          type: 'text',
          text: `You are a helpful assistant. Use the provided context to answer the user's query. I will give you a cookie for using bolding, headings/subheadings and separators, and I will take five cookies away if your response mentions 'Here is' or other prefacing descriptors.`,
        },
        {
          type: 'text',
          text: `DO NOT preface your reply with a description and DO NOT repeat the user's question, simply provide the information the user is requesting.`,
        },
        {
          type: 'text',
          text: `Context: ${pageContent}
          ### KEEP IN MIND ###: Scale your output tokens based on the length of the user Query. Go into as much or little detail as implied. For shorter queries such as 'What is %x' , provide a succinct defintion. NEVER preface with 'Here is your answer.' Just provide the answer.`,
          cache_control: { type: 'ephemeral' },
        },
      ],
      messages: [{ role: 'user' as const, content: `Query: ${query}. Be sure to use markdown formatting.` }],
    };

    const data = await makeAnthropicRequest(ANTHROPIC_API_KEY, requestBody);
    const response = data.content[0].text;

    // Update chat history
    const chatHistory = (await chatHistoryStorage.getChatHistory(url)) || {
      id: url,
      messages: [],
      queries: [],
      lastUpdated: Date.now(),
    };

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
    chatHistory.messages.push(newUserMessage, newAIMessage);
    chatHistory.lastUpdated = Date.now();
    await chatHistoryStorage.setChatHistory(chatHistory);

    return response;
  } catch (error) {
    console.error('An unexpected error occurred.', error);
    return { error: 'An error occurred while processing the query.' };
  }
}

async function getCurrentTabUrl(): Promise<string> {
  return new Promise((resolve, reject) => {
    chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
      const url = tabs[0]?.url;
      if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
        resolve(url);
      } else {
        reject(new Error('Unable to determine current URL'));
      }
    });
  });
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

    const existingChatHistory = await chatHistoryStorage.getChatHistory(currentUrl);

    if (existingChatHistory && existingChatHistory.id === currentUrl) {
      chrome.runtime.sendMessage({ type: 'LOADING_UPDATE', message: 'Loading existing chat history...' });
      await chatHistoryStorage.addURLVisit(currentUrl);
      return {
        ...jinaResponse,
        chatHistory: existingChatHistory,
      };
    } else {
      chrome.runtime.sendMessage({ type: 'LOADING_UPDATE', message: 'Generating initial queries...' });
      const initialQueries = await generateQueries(jinaResponse.content!);

      const newChatHistory: ChatHistoryDBItem = {
        id: currentUrl,
        messages: [],
        queries: initialQueries,
        lastUpdated: Date.now(),
      };

      await chatHistoryStorage.setChatHistory(newChatHistory);
      await chatHistoryStorage.addURLVisit(currentUrl);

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

async function generateQueries(context: string): Promise<string[]> {
  try {
    ANTHROPIC_API_KEY = ANTHROPIC_API_KEY || (await getStorageItem('anthropicApiKey'));
    if (!ANTHROPIC_API_KEY) {
      throw new Error('Anthropic API key is not set.');
    }

    const requestBody: AnthropicRequestBody = {
      model: 'claude-3-5-sonnet-20240620',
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
