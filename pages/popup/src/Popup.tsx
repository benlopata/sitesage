import React, { useEffect, useState } from 'react';
import LoadingSpinner from './LoadingSpinner';
import ChatWindow from './ChatWindow';
import SettingsIcon from './SettingsIcon';
import HistorySearch from './HistorySearch';
import { useDataFetching } from './useDataFetching';

function Popup() {
  const { isLoading, result, error, loadingMessage } = useDataFetching();
  const [activeTab, setActiveTab] = useState<'chat' | 'history'>('chat');

  const openSettings = () => {
    chrome.runtime.openOptionsPage();
  };

  useEffect(() => {
    // Set the body height to the maximum allowed by Chrome
    document.body.style.height = '600px'; // Chrome's max popup height
  }, []);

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
    <div className="flex flex-col h-full bg-white">
      <div className="bg-blue-600 text-white p-4 flex justify-between items-center">
        <h1 className="text-xl font-bold">SiteSage</h1>
        <button
          onClick={openSettings}
          className="text-white hover:bg-blue-700 p-2 rounded-full focus:outline-none focus:ring-2 focus:ring-white">
          <SettingsIcon />
        </button>
      </div>
      <div className="flex border-b">
        <button
          className={`flex-1 py-2 px-4 ${activeTab === 'chat' ? 'bg-white' : 'bg-blue-500 text-white'}`}
          onClick={() => setActiveTab('chat')}>
          Chat
        </button>
        <button
          className={`flex-1 py-2 px-4 ${activeTab === 'history' ? 'bg-white' : 'bg-blue-500 text-white'}`}
          onClick={() => setActiveTab('history')}>
          History Search
        </button>
      </div>
      <div className="flex-grow overflow-y-auto">
        <div className="h-full flex flex-col justify-center items-center p-4">{renderContent()}</div>
      </div>
    </div>
  );
}

export default Popup;
