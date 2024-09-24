import { useState, useEffect } from 'react';
import LoadingSpinner from './LoadingSpinner';
import ChatWindow from './ChatWindow';
import type { JinaAIResponse } from '@extension/shared';
import SettingsIcon from './SettingsIcon';

function Popup() {
  const [pageContentLoading, setPageContentLoading] = useState(true);
  const [queriesLoading, setQueriesLoading] = useState(false);
  const [result, setResult] = useState<JinaAIResponse | null>(null);
  const [initialQueries, setInitialQueries] = useState<string[]>([]);

  useEffect(() => {
    const processCurrentTab = async () => {
      try {
        const response: JinaAIResponse = await new Promise((resolve, reject) => {
          chrome.runtime.sendMessage({ action: 'processCurrentTab' }, response => {
            if (chrome.runtime.lastError) {
              console.error('Runtime error:', chrome.runtime.lastError);
              reject(new Error(chrome.runtime.lastError.message));
            } else {
              resolve(response);
            }
          });
        });

        setResult(response);
        console.log(`JINA API response ${response}`);
        if (response?.content) {
          setQueriesLoading(true);
          await generateInitialQueries(response.content);
        } else {
          console.error('No content in response');
          setPageContentLoading(false);
        }
      } catch (error) {
        console.error('Error processing tab:', error);
        setPageContentLoading(false);
      } finally {
        setPageContentLoading(false);
      }
    };
    processCurrentTab();
  }, []);

  const generateInitialQueries = async (context: string) => {
    try {
      const queries: string[] = await new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({ action: 'generateQueries', context }, response => {
          if (chrome.runtime.lastError) {
            console.error('Runtime error:', chrome.runtime.lastError);
            reject(new Error(chrome.runtime.lastError.message));
          } else if (!response || !Array.isArray(response) || response.length === 0) {
            console.error('Invalid response:', response);
            reject(new Error('Invalid response from query generation'));
          } else {
            resolve(response);
          }
        });
      });

      setInitialQueries(queries);
    } catch (error) {
      console.error('Error generating initial queries:', error);
      setInitialQueries(['Error generating initial queries. Please try asking a question.']);
    } finally {
      setQueriesLoading(false);
    }
  };
  const openSettings = () => {
    chrome.runtime.openOptionsPage();
  };
  const renderContent = () => {
    if (pageContentLoading) {
      return (
        <div className="flex flex-col items-center">
          <LoadingSpinner />
          <p className="mt-4 text-gray-600">Reading page contents...</p>
        </div>
      );
    } else if (queriesLoading) {
      return (
        <div className="flex flex-col items-center">
          <LoadingSpinner />
          <p className="mt-4 text-gray-600">Generating questions...</p>
        </div>
      );
    } else if (result && initialQueries.length > 0) {
      return (
        <div className="w-full h-full">
          <ChatWindow initialContent={result} initialQueries={initialQueries} />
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
      <div className="flex-grow flex flex-col justify-center items-center p-4">{renderContent()}</div>
    </div>
  );
}

export default Popup;
