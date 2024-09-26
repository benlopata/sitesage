import React, { useState, useEffect } from 'react';
import LoadingSpinner from './LoadingSpinner';
import ChatWindow from './ChatWindow';
import type { JinaAIResponse, ChatHistoryResponse } from '@extension/shared';
import SettingsIcon from './SettingsIcon';
import { chatHistoryStorage } from '@extension/storage';
import HistorySearch from './HistorySearch';

type ResponseType = JinaAIResponse | ChatHistoryResponse | { error: string };

function Popup() {
  const [isLoading, setIsLoading] = useState(true);
  const [loadingMessage, setLoadingMessage] = useState('Processing current page...');
  const [result, setResult] = useState<ResponseType | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'chat' | 'history'>('chat');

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

        // Set a new timeout to append "(this could take a while)" after 5 seconds
        timeoutId = setTimeout(() => {
          setLoadingMessage(prevMessage => `${prevMessage} (this could take a while)`);
        }, 3000);
      }
    };

    chrome.runtime.onMessage.addListener(messageListener);
    processCurrentTab();

    return () => {
      chrome.runtime.onMessage.removeListener(messageListener);
      if (timeoutId) window.clearTimeout(timeoutId);
    };
  }, []);

  const openSettings = () => {
    chrome.runtime.openOptionsPage();
  };

  const renderContent = () => {
    if (isLoading) {
      return (
        <div className="flex flex-col items-center">
          <LoadingSpinner />
          <p className="mt-4 text-gray-600">{loadingMessage}</p>
        </div>
      );
    } else if (error) {
      return <p className="text-red-500">{error}</p>;
    } else if (result && !('error' in result)) {
      return (
        <div className="w-full h-full">
          {activeTab === 'chat' ? (
            <ChatWindow initialContent={result} initialQueries={result.chatHistory.queries} />
          ) : (
            <HistorySearch />
          )}
        </div>
      );
    } else {
      return <p className="text-red-500">Error processing tab. Please try again.</p>;
    }
  };

  return (
    <div className="w-auto h-[600px] flex flex-col bg-white">
      <div className="bg-blue-600 text-white p-4 flex justify-between items-center">
        <h1 className="text-2xl font-bold">SiteSage</h1>
        <button
          onClick={openSettings}
          className="text-white hover:bg-blue-700 p-2 rounded-full focus:outline-none focus:ring-2 focus:ring-white">
          <SettingsIcon />
        </button>
      </div>
      <div className="flex border-b">
        <button
          className={`flex-1 py-2 px-4 ${activeTab === 'chat' ? 'bg-blue-100 border-b-2 border-blue-500' : ''}`}
          onClick={() => setActiveTab('chat')}>
          Chat
        </button>
        <button
          className={`flex-1 py-2 px-4 ${activeTab === 'history' ? 'bg-blue-100 border-b-2 border-blue-500' : ''}`}
          onClick={() => setActiveTab('history')}>
          History Search
        </button>
      </div>
      <div className="flex-grow flex flex-col justify-center items-center p-4 overflow-y-auto">{renderContent()}</div>
    </div>
  );
}

export default Popup;
