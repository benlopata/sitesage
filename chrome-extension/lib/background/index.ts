import type { JinaAIResponse } from '@extension/shared';

// let ANTHROPIC_API_KEY: string | null = null;

const JINA_API_KEY: string = process.env.JINA_API_KEY || '';
if (!JINA_API_KEY) {
  console.error('JINA_API_KEY is not set in the .env file');
}
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || '';
if (!ANTHROPIC_API_KEY) {
  console.error('ANTHROPIC_API_KEY is not set in the .env file');
}

chrome.runtime.onMessage.addListener((request, _, sendResponse) => {
  if (request.action === 'processQuery') {
    console.log(`user query: ${request.query}`);
    processQuery(request.query!, request.context!)
      .then(sendResponse)
      .catch(error => {
        console.error('Error in processQuery:', error);
        sendResponse(`Error processing ${request.query}: ${error.message}`);
      });
    return true;
  } else if (request.action === 'processCurrentTab') {
    processCurrentTab()
      .then(sendResponse)
      .catch(error => {
        console.error('Error in processCurrentTab:', error);
        sendResponse(null);
      });
    return true;
  }
  return false;
});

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
// For getting API key from browser storage.
// chrome.storage.onChanged.addListener((changes, namespace) => {
//   if (namespace === 'sync' && changes.anthropicApiKey) {
//     ANTHROPIC_API_KEY = changes.anthropicApiKey.newValue;
//   }
// });

const processQuery = async (query: string, context: string): Promise<string> => {
  if (!ANTHROPIC_API_KEY) {
    return 'Please set your Anthropic API key in the extension settings.';
  }

  const requestBody = {
    model: 'claude-3-5-sonnet-20240620',
    max_tokens: 1000,
    system: [
      {
        type: 'text',
        text: "You are a helpful assistant. Use the provided context to answer the user's query.",
      },
      {
        type: 'text',
        text: `Context: ${context}`,
        cache_control: { type: 'ephemeral' },
      },
    ],
    messages: [{ role: 'user', content: `Query: ${query}` }],
  };

  console.log('Request body:', JSON.stringify(requestBody, null, 2));

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'anthropic-beta': 'prompt-caching-2024-07-31',
      },
      body: JSON.stringify(requestBody),
    });

    const responseText = await response.text();
    console.log('Response status:', response.status);
    console.log('Response headers:', JSON.stringify(Object.fromEntries(response.headers), null, 2));
    console.log('Response body:', responseText);

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}, message: ${responseText}`);
    }

    const data = JSON.parse(responseText);

    if (!data.content || !data.content[0] || !data.content[0].text) {
      throw new Error('Unexpected response structure from Anthropic API');
    }

    return data.content[0].text;
  } catch (error) {
    console.error('Error processing query:', error);
    return `Error processing query: ${error.message}. Please try again or check your API key.`;
  }
};

const headers: { [key: string]: string } = {
  Accept: 'text/event-stream',
  Authorization: `Bearer ${JINA_API_KEY}`,
  'X-With-Links-Summary': 'true',
};

async function processCurrentTab(): Promise<JinaAIResponse | null> {
  const url = await getCurrentTabUrl();
  if (!url) {
    console.error('Invalid or unsupported URL');
    return null;
  }

  let jinaUrl: string;
  try {
    jinaUrl = `https://r.jina.ai/${url}`;
    new URL(jinaUrl);
  } catch (error) {
    console.error('Error constructing Jina URL:', error);
    return null;
  }

  try {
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

    // Format the content for better markdown display
    if (content) {
      content = content.replace(/\n/g, '<br>'); // Replace single newlines with <br>
    }

    const result: JinaAIResponse = { title, content };
    console.log('Formatted data:', result);
    return result;
  } catch (error) {
    console.error('Error:', error);
    return null;
  }
}
