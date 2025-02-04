import React, { useState, useEffect } from 'react';
import { chatHistoryStorage, type URLHistoryDBItem } from '@extension/storage';

const HistorySearch: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [allHistories, setAllHistories] = useState<URLHistoryDBItem[]>([]);
  const [filteredHistories, setFilteredHistories] = useState<URLHistoryDBItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadAllHistories();
  }, []);

  const loadAllHistories = async () => {
    try {
      const histories = (await chatHistoryStorage.getURLHistory()) as URLHistoryDBItem[];
      const sortedHistories = histories.sort((a, b) => {
        // Sort in descending order (most recent first)
        return (b.lastVisited || 0) - (a.lastVisited || 0);
      });
      setAllHistories(sortedHistories);
      setFilteredHistories(sortedHistories);
    } catch (error) {
      console.error('Error loading histories:', error);
      setError('Failed to load browsing history');
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true); // Now we're using setIsLoading
    try {
      if (!searchQuery.trim()) {
        setFilteredHistories(allHistories);
        return;
      }

      const lowercaseQuery = searchQuery.toLowerCase();
      const filtered = allHistories.filter(
        item =>
          item.url.toLowerCase().includes(lowercaseQuery) ||
          (item.summary && item.summary.toLowerCase().includes(lowercaseQuery)),
      );
      setFilteredHistories(filtered);
    } finally {
      setIsLoading(false);
    }
  };

  const highlightText = (text: string, query: string) => {
    if (!query.trim()) return text;
    const regex = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    return text.replace(regex, '<mark>$1</mark>');
  };

  return (
    <div className="w-full p-2 max-h-[600px] overflow-y-auto bg-white dark:bg-gray-800">
      <form onSubmit={handleSearch} className="mb-2">
        <input
          type="text"
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          placeholder="Search history..."
          className="w-full p-1 text-sm border rounded dark:bg-gray-700 dark:text-white dark:border-gray-600"
        />
        <button
          type="submit"
          className="mt-1 w-full px-2 py-1 text-sm bg-blue-500 text-white rounded disabled:bg-gray-400 hover:bg-blue-600 dark:bg-blue-600 dark:hover:bg-blue-700"
          disabled={isLoading}>
          {isLoading ? 'Searching...' : 'Search'}
        </button>
      </form>
      {error && <p className="text-red-500 dark:text-red-400 text-xs mb-2">{error}</p>}

      {searchQuery ? (
        <div className="space-y-2">
          {filteredHistories.map((item, index) => (
            <div key={index} className="bg-white dark:bg-gray-700 shadow rounded p-2 text-xs">
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 dark:text-blue-400 hover:underline break-all"
                title={item.url}>
                <span
                  dangerouslySetInnerHTML={{
                    __html: highlightText(item.url, searchQuery),
                  }}
                />
              </a>
              <p className="text-gray-500 dark:text-white mt-1">
                Last: {item.lastVisited ? new Date(item.lastVisited).toLocaleString() : 'N/A'}
              </p>
              {item.summary && (
                <p className="mt-1 break-words dark:text-white">
                  <span dangerouslySetInnerHTML={{ __html: highlightText(item.summary, searchQuery) }} />
                </p>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-x-hidden overflow-y-auto max-h-[500px]">
          <table className="w-full text-xs">
            <thead className="bg-gray-50 dark:bg-gray-700 sticky top-0">
              <tr>
                <th className="px-1 py-1 text-left dark:text-white">URL</th>
                <th className="px-1 py-1 text-left w-24 dark:text-white">Last Visited</th>
              </tr>
            </thead>
            <tbody className="dark:text-gray-300">
              {allHistories.map((item, index) => (
                <tr key={index} className="border-b dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-600">
                  <td className="px-1 py-1">
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 dark:text-blue-400 hover:underline break-all"
                      title={item.url}>
                      {item.url}
                    </a>
                  </td>
                  <td className="px-1 py-1 text-xs">
                    {item.lastVisited ? new Date(item.lastVisited).toLocaleString() : 'N/A'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default HistorySearch;
