import { useState, useEffect } from 'react';
import type { ChatHistoryResponse, JinaAIResponse } from '@extension/shared';

type ResponseType = JinaAIResponse | ChatHistoryResponse | { error: string };

export function useDataFetching() {
  const [isLoading, setIsLoading] = useState(true);
  const [result, setResult] = useState<ResponseType | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingMessage, setLoadingMessage] = useState('Processing current page...');

  useEffect(() => {
    let timeoutId: number;

    const processCurrentTab = async () => {
      try {
        const response: ResponseType = await new Promise((resolve, reject) => {
          chrome.runtime.sendMessage({ action: 'processCurrentTab' }, response => {
            if (chrome.runtime.lastError) {
              console.error('Runtime error:', chrome.runtime.lastError);
              reject(new Error(chrome.runtime.lastError.message));
            } else {
              resolve(response);
            }
          });
        });

        if ('error' in response) {
          setError(response.error);
        } else {
          setResult(response);
          console.log(`API response:`, response);
        }
      } catch (error) {
        console.error('Error processing tab:', error);
        setError(error instanceof Error ? error.message : 'An unexpected error occurred');
      } finally {
        setIsLoading(false);
      }
    };

    const messageListener = (message: { type: string; message: string }) => {
      if (message.type === 'LOADING_UPDATE') {
        setLoadingMessage(message.message);

        // Clear any existing timeout
        if (timeoutId) clearTimeout(timeoutId);

        // Set a new timeout to append "(this could take a while)" after some wait
        timeoutId = setTimeout(() => {
          setLoadingMessage(prevMessage => `${prevMessage} \n (this could take a moment)`);
        }, 1750);
      }
    };

    chrome.runtime.onMessage.addListener(messageListener);
    processCurrentTab();

    return () => {
      chrome.runtime.onMessage.removeListener(messageListener);
      if (timeoutId) window.clearTimeout(timeoutId);
    };
  }, []);

  return { isLoading, result, error, loadingMessage };
}
