import React, { useState } from 'react';
import { chatHistoryStorage } from '@extension/storage';

interface HistoryResult {
  url: string;
  lastVisited: number;
  summary: string;
}

const HistorySearch: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<HistoryResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim() || isLoading) return;

    setIsLoading(true);
    try {
      const response = await new Promise<string>(resolve => {
        chrome.runtime.sendMessage(
          {
            action: 'processQuery',
            query: `/historysearch ${searchQuery}`,
            isHistorySearch: true,
          },
          response => {
            resolve(response as string);
          },
        );
      });

      const urls = response.split('\n').filter(url => url.trim() !== '');
      const urlHistories = await chatHistoryStorage.getURLHistory();
      const results = urls.map(url => {
        const historyItem = urlHistories.find(item => item.url === url);
        return {
          url,
          lastVisited: historyItem ? historyItem.lastVisited : 0,
          summary: historyItem ? historyItem.summary : '',
        };
      });
      setSearchResults(results);
    } catch (error) {
      console.error('Error searching history:', error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="p-4">
      <form onSubmit={handleSearch} className="mb-4">
        <input
          type="text"
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          placeholder="Search your browsing history..."
          className="w-full p-2 border rounded-lg"
        />
        <button
          type="submit"
          className="mt-2 w-full px-4 py-2 bg-blue-500 text-white rounded-lg disabled:bg-gray-400"
          disabled={isLoading || !searchQuery.trim()}>
          {isLoading ? 'Searching...' : 'Search'}
        </button>
      </form>
      <div className="space-y-4">
        {searchResults.map((result, index) => (
          <div key={index} className="bg-white shadow rounded-lg p-3">
            <a href={result.url} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
              {result.url}
            </a>
            <p className="text-sm text-gray-500 mt-1">Last visited: {new Date(result.lastVisited).toLocaleString()}</p>
            {result.summary && <p className="text-sm mt-2">{result.summary}</p>}
          </div>
        ))}
      </div>
    </div>
  );
};

export default HistorySearch;
