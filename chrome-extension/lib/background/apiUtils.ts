import type { AnthropicRequestBody, JinaAIResponse } from '@extension/shared';

export async function getStorageItem(key: string): Promise<string | undefined> {
  const result = await chrome.storage.local.get(key);
  return result[key];
}

export async function makeAnthropicRequest(apiKey: string, requestBody: AnthropicRequestBody) {
  // console.log('Making Anthropic request with body:', JSON.stringify(requestBody, null, 2));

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
      body: JSON.stringify(requestBody),
      signal: controller.signal,
    });

    const responseBody = await response.text();
    // console.log('Anthropic API response status:', response.status);
    // console.log('Anthropic API response body:', responseBody);

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}, body: ${responseBody}`);
    }

    return JSON.parse(responseBody);
  } catch (error) {
    console.error('Error in makeAnthropicRequest:', error);
    throw error;
  } finally {
    clearTimeout(timeoutId);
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
