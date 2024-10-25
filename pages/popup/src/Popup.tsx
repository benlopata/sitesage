import React, { useEffect, useState } from 'react';
import LoadingSpinner from './LoadingSpinner';
import ChatWindow from './ChatWindow';
import SettingsIcon from './SettingsIcon';
import HistorySearch from './HistorySearch';
import { useDataFetching } from './useDataFetching';
import { useTheme } from './useTheme';

function Popup() {
  const { isLoading, result, error, loadingMessage } = useDataFetching();
  const [activeTab, setActiveTab] = useState<'chat' | 'history'>('chat');
  const { theme, toggleTheme } = useTheme();
  const [iconUrl, setIconUrl] = useState('');

  useEffect(() => {
    // Get the URL for the icon
    const url = chrome.runtime.getURL('SiteSage-icon.png');
    setIconUrl(url);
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
        <div className="w-full h-full overflow-hidden">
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
    <div className={`flex flex-col h-[600px] w-[300px] ${theme === 'dark' ? 'dark' : ''}`}>
      <div className="bg-blue-600 dark:bg-blue-800 text-white p-4 flex items-center max-h-14">
        <img src={iconUrl} alt="SiteSage" className="w-8 h-8 mr-2" />
        <h1 className="text-xl font-bold">SiteSage</h1>
        <div className="flex items-center ml-12">
          <button
            onClick={toggleTheme}
            className="mr-2 text-white hover:bg-blue-700 dark:hover:bg-blue-900 p-2 rounded-full focus:outline-none focus:ring-2 focus:ring-white">
            {theme === 'light' ? (
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                <path d="M17.293 13.293A8 8 0 016.707 2.707a8.001 8.001 0 1010.586 10.586z" />
              </svg>
            ) : (
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                <path
                  fillRule="evenodd"
                  d="M10 2a1 1 0 011 1v1a1 1 0 11-2 0V3a1 1 0 011-1zm4 8a4 4 0 11-8 0 4 4 0 018 0zm-.464 4.95l.707.707a1 1 0 001.414-1.414l-.707-.707a1 1 0 00-1.414 1.414zm2.12-10.607a1 1 0 010 1.414l-.706.707a1 1 0 11-1.414-1.414l.707-.707a1 1 0 011.414 0zM17 11a1 1 0 100-2h-1a1 1 0 100 2h1zm-7 4a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM5.05 6.464A1 1 0 106.465 5.05l-.708-.707a1 1 0 00-1.414 1.414l.707.707zm1.414 8.486l-.707.707a1 1 0 01-1.414-1.414l.707-.707a1 1 0 011.414 1.414zM4 11a1 1 0 100-2H3a1 1 0 000 2h1z"
                  clipRule="evenodd"
                />
              </svg>
            )}
          </button>
          <button
            onClick={openSettings}
            className="text-white hover:bg-blue-700 dark:hover:bg-blue-900 p-2 rounded-full focus:outline-none focus:ring-2 focus:ring-white">
            <SettingsIcon />
          </button>
        </div>
      </div>
      <div className="flex border-b dark:border-gray-700">
        <button
          className={`flex-1 py-2 px-4 ${
            activeTab === 'chat'
              ? 'bg-white dark:bg-gray-800 text-black dark:text-white'
              : 'bg-blue-500 dark:bg-blue-700 text-white'
          }`}
          onClick={() => setActiveTab('chat')}>
          Chat
        </button>
        <button
          className={`flex-1 py-2 px-4 ${
            activeTab === 'history'
              ? 'bg-white dark:bg-gray-800 text-black dark:text-white'
              : 'bg-blue-500 dark:bg-blue-700 text-white'
          }`}
          onClick={() => setActiveTab('history')}>
          History Search
        </button>
      </div>
      <div className="flex-grow overflow-hidden bg-white dark:bg-gray-900 text-black dark:text-white">
        {renderContent()}
      </div>
    </div>
  );
}

export default Popup;
