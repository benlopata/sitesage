import type { AnthropicRequestBody, JinaAIResponse } from '@extension/shared';
import { Langfuse } from 'langfuse';
import { chatHistoryStorage } from '@extension/storage';

// Initialize Langfuse client with empty keys initially
let langfuse: Langfuse | null = null;

// Initialize Langfuse with keys from storage
async function initLangfuse() {
  const result = await chrome.storage.local.get(['langfuseSecretKey', 'langfusePublicKey', 'langfuseHostUrl']);
  if (result.langfuseSecretKey && result.langfusePublicKey) {
    langfuse = new Langfuse({
      secretKey: result.langfuseSecretKey,
      publicKey: result.langfusePublicKey,
      baseUrl: result.langfuseHostUrl || 'https://us.cloud.langfuse.com',
    });
  }
}

// Initialize on startup
initLangfuse();

// Listen for changes to Langfuse keys
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'local') {
    const needsUpdate = ['langfuseSecretKey', 'langfusePublicKey', 'langfuseHostUrl'].some(key => changes[key]);
    if (needsUpdate) {
      initLangfuse();
    }
  }
});

export async function getStorageItem(key: string): Promise<string | undefined> {
  const result = await chrome.storage.local.get(key);
  return result[key];
}

export async function makeAnthropicRequest(apiKey: string, requestBody: AnthropicRequestBody) {
  // Extract metadata for Langfuse and remove from request body
  const metadata = requestBody.metadata;
  const { metadata: _, ...anthropicRequestBody } = requestBody;

  // Get sessionId from chatHistory if chatHistoryId is provided
  let sessionId = metadata?.sessionId;
  if (metadata?.chatHistoryId && !sessionId) {
    const chatHistory = await chatHistoryStorage.getChatHistory(metadata.chatHistoryId);
    sessionId = chatHistory?.sessionId;
  }

  // Create a new trace for this request if Langfuse is initialized
  const trace = langfuse?.trace({
    name: metadata?.type,
    sessionId: sessionId,
    metadata: {
      chatHistoryId: metadata?.chatHistoryId,
    },
  });

  // Create a generation for this specific API call
  const generation = trace?.generation({
    name: 'chat-completion',
    model: anthropicRequestBody.model,
    modelParameters: {
      maxTokens: anthropicRequestBody.max_tokens,
    },
    input: {
      messages: anthropicRequestBody.messages,
      system: anthropicRequestBody.system,
    },
  });

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000); // 30 second timeout

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Api-Key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-beta': 'prompt-caching-2024-07-31',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify(anthropicRequestBody),
      signal: controller.signal,
    });

    const responseBody = await response.text();

    if (!response.ok) {
      const error = new Error(`HTTP error! status: ${response.status}, body: ${responseBody}`);
      generation?.update({
        metadata: {
          error: error.message,
          statusCode: response.status,
        },
      });
      throw error;
    }

    const data = JSON.parse(responseBody);

    generation?.end({
      output: data.content[0].text,
    });

    return data;
  } catch (error) {
    console.error('Error in makeAnthropicRequest:', error);
    generation?.update({
      metadata: {
        error: error instanceof Error ? error.message : 'Unknown error',
      },
    });
    throw error;
  } finally {
    clearTimeout(timeoutId);
    await langfuse?.shutdownAsync();
  }
}

export async function makeJinaRequest(apiKey: string, url: string): Promise<Omit<JinaAIResponse, 'chatHistory'>> {
  const jinaUrl = `https://r.jina.ai/${url}`;

  const headers = {
    Accept: 'text/event-stream',
    Authorization: `Bearer ${apiKey}`,
  };

  const response = await fetch(jinaUrl, { headers });
  const data = await response.text();

  // Parse SSE data
  const events = data.split('\n\n');
  let content = '';
  let title = '';

  events.forEach(event => {
    const lines = event.split('\n');
    const dataLine = lines.find(line => line.startsWith('data: '));
    if (dataLine) {
      const jsonData = JSON.parse(dataLine.slice(6));
      if (jsonData.content) content += jsonData.content;
      if (jsonData.title && !title) title = jsonData.title;
    }
  });

  if (content) {
    content = content.replace(/\n/g, '<br>');
  }

  return { url, title, content };
}

export async function getCurrentTabUrl(): Promise<string> {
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

export async function makeOllamaRequest(model: string, messages: Array<{ role: string; content: string }>) {
  // Create a new trace for this request
  const trace = langfuse?.trace({
    name: 'ollama-chat',
  });

  // Create a generation for this specific API call
  const generation = trace?.generation({
    name: 'chat-completion',
    model: model,
    input: messages,
  });

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000); // 30 second timeout

  try {
    const response = await fetch('http://localhost:11434/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages,
        stream: false,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorText = await response.text();
      const error = new Error(`HTTP error! status: ${response.status}, body: ${errorText}`);
      generation?.update({
        metadata: {
          error: error.message,
          statusCode: response.status,
        },
      });
      throw error;
    }

    const data = await response.json();

    // Update the generation with success
    generation?.update({
      output: data.message,
      metadata: {
        statusCode: response.status,
      },
    });

    return data.message;
  } catch (error) {
    console.error('Error in makeOllamaRequest:', error);
    generation?.update({
      metadata: {
        error: error instanceof Error ? error.message : 'Unknown error',
      },
    });
    throw error;
  } finally {
    clearTimeout(timeoutId);
    await langfuse?.shutdownAsync();
  }
}
