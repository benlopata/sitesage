import type { AnthropicRequestBody, JinaAIResponse } from '@extension/shared';
import { getStorageItem, makeAnthropicRequest, makeJinaRequest } from './apiUtils';
import { chatHistoryStorage } from '@extension/storage';

// API Key Storage
let ANTHROPIC_API_KEY: string | undefined;
let JINA_API_KEY: string | undefined;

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
const handleURLVisit = async (url: string) => {
  // For now, we'll use an empty array for vectorizedSummary
  console.log(`logging page visit`);
  await chatHistoryStorage.addURLVisit(url);
};
chrome.runtime.onInstalled.addListener(async () => {
  try {
    await chatHistoryStorage.init();
    console.log('IndexedDB initialized successfully');
  } catch (error) {
    console.error('Error initializing IndexedDB:', error);
  }
});
// Event Handlers
chrome.runtime.onMessage.addListener((request, _, sendResponse) => {
  if (request.action === 'processQuery') {
    processQuery(request.query!, request.context!)
      .then(async response => {
        const currentHistory = (await chatHistoryStorage.getRecentChatHistory()) || { messages: [], queries: [] };
        currentHistory.messages.push({
          type: 'user',
          content: request.query,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        currentHistory.messages.push({ type: 'ai', content: response, createdAt: Date.now(), updatedAt: Date.now() });
        console.log(`adding Q/A pair to DB record`);
        await chatHistoryStorage.setRecentChatHistory(currentHistory);
        sendResponse(response);
      })
      .catch(error => {
        console.error('Error in processQuery:', error);
        sendResponse(`Error processing ${request.query}: ${error.message}`);
      });
    return true;
  } else if (request.action === 'generateQueries') {
    generateQueries(request.context)
      .then(async queries => {
        const currentHistory = (await chatHistoryStorage.getRecentChatHistory()) || { messages: [], queries: [] };
        currentHistory.queries = queries;
        console.log(`adding generated queries to DB record`);
        await chatHistoryStorage.setRecentChatHistory(currentHistory);
        sendResponse(queries);
      })
      .catch(error => {
        console.error('Error generating queries:', error);
        sendResponse([]);
      });
    return true;
  } else if (request.action === 'processCurrentTab') {
    const checkHistory = async () => {
      const currentHistory = (await chatHistoryStorage.getRecentChatHistory()) || { messages: [], queries: [] };
      console.log(currentHistory);
    };
    checkHistory();
    processCurrentTab()
      .then(async response => {
        if (response && !('error' in response)) {
          await handleURLVisit(response.url || '');
          sendResponse(response);
        } else {
          sendResponse(response);
        }
      })
      .catch(error => {
        console.error('Error in processCurrentTab:', error);
        sendResponse({ error: 'An unexpected error occurred.' });
      });
    return true;
  }
});

const generateQueries = async (context: string): Promise<string[]> => {
  try {
    ANTHROPIC_API_KEY = ANTHROPIC_API_KEY || (await getStorageItem('anthropicApiKey'));
    if (!ANTHROPIC_API_KEY) {
      console.error('Anthropic API key is not set.');
      return ['What are the main points discussed in this content?'];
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
    return ['What are the main points discussed in this content?'];
  }
};

const processQuery = async (query: string, context: string): Promise<string> => {
  ANTHROPIC_API_KEY = ANTHROPIC_API_KEY || (await getStorageItem('anthropicApiKey'));
  if (!ANTHROPIC_API_KEY) {
    return 'Please set your Anthropic API key in the extension settings.';
  }

  const requestBody = {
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
        text: `Context: ${context}
        ### KEEP IN MIND ###: Scale your output tokens based on the length of the user Query. Go into as much or little detail as implied. For shorter queries such as 'What is %x' , provide a succinct defintion. NEVER preface with 'Here is your answer.' Just provide the answer.`,
        cache_control: { type: 'ephemeral' },
      },
    ],
    messages: [{ role: 'user' as const, content: `Query: ${query}. Be sure to use markdown formatting.` }],
  };

  try {
    const data = await makeAnthropicRequest(ANTHROPIC_API_KEY, requestBody);
    return data.content[0].text;
  } catch (error) {
    console.error('An unexpected error occurred.', error);
    if (error instanceof Error) {
      return `Error processing query: ${error.message}. Please try again or check your API key.`;
    } else {
      return `An unknown error occurred. Please try again or check your API key.`;
    }
  }
};

function getCurrentTabUrl(): Promise<string | null> {
  return new Promise(resolve => {
    chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
      const url = tabs[0]?.url;
      if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
        resolve(url);
      } else {
        resolve(null);
      }
    });
  });
}

async function processCurrentTab(): Promise<JinaAIResponse | { error: string } | null> {
  const url = await getCurrentTabUrl();
  if (!url) {
    return { error: 'Invalid or unsupported URL' };
  }

  JINA_API_KEY = JINA_API_KEY || (await getStorageItem('jinaApiKey'));
  if (!JINA_API_KEY) {
    return { error: 'JinaAI API key is not set. Please go to the Settings page to set your API key.' };
  }

  try {
    return await makeJinaRequest(JINA_API_KEY, url);
  } catch (error) {
    console.error('Error:', error);
    return { error: 'An error occurred while processing the current tab.' };
  }
}
