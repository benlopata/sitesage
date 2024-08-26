import type { JinaAIResponse } from '@extension/shared';
import Markdown from 'markdown-to-jsx';
import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import './ChatWindow.css';
import debounce from 'lodash/debounce';

interface ChatWindowProps {
  initialContent: JinaAIResponse;
}

interface ChatMessage {
  type: 'user' | 'ai';
  content: string;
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
    code: { props: { className: 'bg-gray-100 rounded px-1 py-0.5' } },
    pre: { props: { className: 'bg-gray-100 rounded p-4 mb-4 overflow-x-auto' } },
  },
};

const ChatWindow: React.FC<ChatWindowProps> = ({ initialContent }) => {
  const [userQuery, setUserQuery] = useState('');
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [chatHistory]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userQuery.trim() || isLoading) return;

    setIsLoading(true);
    const newQuestion: ChatMessage = { type: 'user', content: userQuery };
    setChatHistory(prev => [...prev, newQuestion, { type: 'ai', content: '...' }]);
    setUserQuery('');
    const placeholderIndex = chatHistory.length + 1;

    try {
      const response = await new Promise<string>(resolve => {
        chrome.runtime.sendMessage(
          { action: 'processQuery', query: userQuery, context: initialContent.content },
          response => {
            resolve(response);
          },
        );
      });

      setChatHistory(prev => {
        const newHistory = [...prev];
        newHistory[placeholderIndex] = { type: 'ai', content: response };
        return newHistory;
      });
    } catch (error) {
      console.error('Error processing query:', error);
      setChatHistory(prev => {
        const newHistory = [...prev];
        newHistory[placeholderIndex] = { type: 'ai', content: 'Error processing query. Please try again.' };
        return newHistory;
      });
    } finally {
      setIsLoading(false);
    }
  };
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e as any);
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

  const memoizedChatHistory = useMemo(
    () =>
      chatHistory.map((message, index) => (
        <div
          key={`chat-${index}`}
          className={`p-3 rounded-lg ${message.type === 'user' ? 'bg-blue-100 ml-auto' : 'bg-gray-100'} max-w-3/4`}>
          <Markdown options={markdownOptions}>{message.content}</Markdown>
        </div>
      )),
    [chatHistory],
  );

  return (
    <div className="flex flex-col h-full">
      <div className="bg-gray-100 p-4 rounded-t-lg">
        <h2 className="text-xl font-semibold">{initialContent.title}</h2>
      </div>
      <div ref={chatContainerRef} className="flex-grow overflow-y-auto p-4 space-y-4">
        {memoizedChatHistory}
      </div>
      <form onSubmit={handleSubmit} className="p-4 bg-white border-t">
        <div className="flex space-x-2">
          <textarea
            ref={textareaRef}
            value={userQuery}
            onChange={e => setUserQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            onKeyUp={handleKeyUp}
            onInput={debouncedAdjustTextareaHeight}
            placeholder="What would you like to know?"
            className="flex-grow p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y min-h-[40px] max-h-[200px]"
            disabled={isLoading}
            rows={2}
            style={{ overflow: 'hidden', resize: 'none' }}
            aria-label="Chat input"
          />
          <button
            type="submit"
            className={`bg-blue-500 text-white px-4 py-2 rounded-lg hover:bg-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
              isLoading ? 'opacity-50 cursor-not-allowed' : ''
            }`}
            disabled={isLoading}
            aria-label="Send message">
            {isLoading ? 'Sending...' : 'Send'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default ChatWindow;
