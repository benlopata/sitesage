import { useState, useEffect } from 'react';
import LoadingSpinner from './LoadingSpinner';
import ChatWindow from './ChatWindow';
import type { JinaAIResponse } from '@extension/shared';
import SettingsIcon from './SettingsIcon';

function Popup() {
  const [isLoading, setIsLoading] = useState(true);
  const [result, setResult] = useState<JinaAIResponse | null>(null);

  useEffect(() => {
    processCurrentTab();
  }, []);

  const processCurrentTab = () => {
    console.log('processing page contents.');
    chrome.runtime.sendMessage({ action: 'processCurrentTab' }, response => {
      setResult(response);
      setIsLoading(false);
    });
  };

  const openSettings = () => {
    chrome.runtime.openOptionsPage();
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
      <div className="flex-grow flex flex-col justify-center items-center p-4">
        {isLoading ? (
          <div className="flex flex-col items-center">
            <LoadingSpinner />
            <p className="mt-4 text-gray-600">Reading page contents...</p>
          </div>
        ) : result ? (
          <div className="w-full h-full">
            <ChatWindow initialContent={result} />
          </div>
        ) : (
          <p className="text-red-500">Error processing tab. Please try again.</p>
        )}
      </div>
    </div>
  );
}

export default Popup;
