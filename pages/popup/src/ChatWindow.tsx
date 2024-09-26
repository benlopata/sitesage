import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import type { JinaAIResponse } from '@extension/shared';
import Markdown from 'markdown-to-jsx';
import debounce from 'lodash/debounce';

interface ChatWindowProps {
  initialContent: JinaAIResponse;
  initialQueries: string[];
}

interface ChatMessage {
  type: 'user' | 'ai';
  content: string;
}

interface HistoryResult {
  url: string;
  lastVisited: number;
}

const markdownOptions = {
  overrides: {
    h1: { props: { className: 'text-2xl font-bold mt-6 mb-4' } },
    h2: { props: { className: 'text-xl font-semibold mt-5 mb-3' } },
    h3: { props: { className: 'text-lg font-medium mt-4 mb-2' } },
    h4: { props: { className: 'text-base font-medium mt-3 mb-2' } },
    h5: { props: { className: 'text-sm font-medium mt-3 mb-2' } },
    h6: { props: { className: 'text-sm font-medium mt-3 mb-2' } },
    p: { props: { className: 'mb-4' } },
    ul: { props: { className: 'list-disc pl-5 mb-4' } },
    ol: { props: { className: 'list-decimal pl-5 mb-4' } },
    li: { props: { className: 'mb-2' } },
    a: { props: { className: 'text-blue-600 hover:underline' } },
    blockquote: { props: { className: 'border-l-4 border-gray-300 pl-4 italic my-4' } },
    code: {
      props: {
        className: (message: ChatMessage) =>
          message.type === 'user' ? 'bg-blue-700 text-white rounded px-1 py-0.5' : 'bg-gray-100 rounded px-1 py-0.5',
      },
    },
    pre: {
      props: {
        className: (message: ChatMessage) =>
          message.type === 'user'
            ? 'bg-blue-700 text-white rounded p-4 mb-4 overflow-x-auto'
            : 'bg-gray-100 rounded p-4 mb-4 overflow-x-auto',
      },
    },
    hr: { props: { className: 'my-8 border-t border-gray-300' } },
  },
};

const ChatWindow: React.FC<ChatWindowProps> = ({ initialContent, initialQueries }) => {
  const [userQuery, setUserQuery] = useState<string>('');
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>(initialContent.chatHistory.messages || []);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isQueriesExpanded, setIsQueriesExpanded] = useState<boolean>(true);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [historyResults, setHistoryResults] = useState<HistoryResult[]>([]);
  const [isHistorySearch, setIsHistorySearch] = useState<boolean>(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userQuery.trim() || isLoading) return;
    setIsLoading(true);
    setIsQueriesExpanded(false);
    const newQuestion: ChatMessage = { type: 'user', content: userQuery };
    setChatHistory(prev => [...prev, newQuestion, { type: 'ai', content: '...' }]);
    setUserQuery('');

    try {
      const response = await new Promise<string | { error: string }>(resolve => {
        chrome.runtime.sendMessage(
          { action: 'processQuery', query: userQuery, context: initialContent.content },
          response => {
            resolve(response);
          },
        );
      });

      setChatHistory(prev => {
        const newHistory = [...prev];
        if (typeof response === 'string') {
          newHistory[newHistory.length - 1] = { type: 'ai', content: response };
        } else {
          newHistory[newHistory.length - 1] = { type: 'ai', content: `Error: ${response.error}` };
        }
        return newHistory;
      });
    } catch (error) {
      console.error('Error processing query:', error);
      setChatHistory(prev => {
        const newHistory = [...prev];
        newHistory[newHistory.length - 1] = { type: 'ai', content: 'Error processing query. Please try again.' };
        return newHistory;
      });
    } finally {
      setIsLoading(false);
      setHistoryIndex(-1);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e as unknown as React.FormEvent);
    }
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const userMessages = chatHistory.filter(msg => msg.type === 'user');

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (historyIndex < userMessages.length - 1) {
        const newIndex = historyIndex + 1;
        setHistoryIndex(newIndex);
        setUserQuery(userMessages[userMessages.length - 1 - newIndex].content);
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIndex > -1) {
        const newIndex = historyIndex - 1;
        setHistoryIndex(newIndex);
        setUserQuery(newIndex === -1 ? '' : userMessages[userMessages.length - 1 - newIndex].content);
      }
    }
  };

  const adjustTextareaHeight = useCallback(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  }, []);

  const debouncedAdjustTextareaHeight = useMemo(() => debounce(adjustTextareaHeight, 100), [adjustTextareaHeight]);

  useEffect(() => {
    debouncedAdjustTextareaHeight();
  }, [userQuery, debouncedAdjustTextareaHeight]);

  const renderHistoryResults = () => (
    <div className="mt-4">
      <h3 className="text-lg font-semibold mb-2">Search Results</h3>
      <ul className="space-y-2">
        {historyResults.map((result, index) => (
          <li key={index} className="bg-white shadow rounded-lg p-3">
            <a href={result.url} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
              {result.url}
            </a>
            <p className="text-sm text-gray-500 mt-1">Last visited: {new Date(result.lastVisited).toLocaleString()}</p>
          </li>
        ))}
      </ul>
    </div>
  );

  const toggleQueriesExpanded = () => {
    setIsQueriesExpanded(prev => !prev);
  };

  return (
    <div className="flex flex-col h-full">
      {initialContent.title && (
        <h1 className="text-xl font-bold p-4 bg-gray-100 text-center">{initialContent.title}</h1>
      )}
      <div className="flex-grow overflow-y-auto p-4" ref={chatContainerRef}>
        {chatHistory.map((message, index) => (
          <div key={index} className={`mb-4 ${message.type === 'user' ? 'text-right' : 'text-left'}`}>
            <div
              className={`inline-block p-2 rounded-lg ${
                message.type === 'user' ? 'bg-blue-500 text-white' : 'bg-gray-200'
              }`}>
              <Markdown options={markdownOptions}>{message.content}</Markdown>
            </div>
          </div>
        ))}
      </div>
      <div className="p-4 border-t">
        <div className="mb-4">
          <button
            onClick={toggleQueriesExpanded}
            className="w-full px-3 py-2 bg-gray-200 text-gray-700 rounded-lg text-sm hover:bg-gray-300 transition-colors">
            {isQueriesExpanded ? 'Hide Suggested Queries' : 'Show Suggested Queries'}
          </button>
          {isQueriesExpanded && initialQueries.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {initialQueries.map((query, index) => (
                <button
                  key={index}
                  onClick={() => setUserQuery(query)}
                  className="px-3 py-1 bg-gray-100 text-gray-700 rounded-lg text-sm hover:bg-gray-200 transition-colors">
                  {query}
                </button>
              ))}
            </div>
          )}
        </div>
        <form onSubmit={handleSubmit} className="flex items-center">
          <textarea
            ref={textareaRef}
            className="flex-grow p-2 border rounded-lg resize-none"
            rows={1}
            value={userQuery}
            onChange={e => setUserQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            onKeyUp={handleKeyUp}
            placeholder="Type your message..."
          />
          <button
            type="submit"
            className="ml-2 px-4 py-2 bg-blue-500 text-white rounded-lg disabled:bg-gray-400"
            disabled={isLoading || !userQuery.trim()}>
            {isLoading ? 'Sending...' : 'Send'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default ChatWindow;
