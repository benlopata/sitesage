import type { JinaAIResponse } from '@extension/shared';
import React, { useState, useRef, useEffect } from 'react';

interface ChatWindowProps {
  initialContent: JinaAIResponse;
}

const ChatWindow: React.FC<ChatWindowProps> = ({ initialContent }) => {
  const [userQuery, setUserQuery] = useState('');
  const [chatHistory, setChatHistory] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const chatContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [chatHistory]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userQuery.trim() || isLoading) return;

    setIsLoading(true);
    setChatHistory(prev => [...prev, `Q: ${userQuery}`]);
    setUserQuery('');
    const placeholderIndex = chatHistory.length;
    setChatHistory(prev => [...prev, 'A: ...']);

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
        newHistory[placeholderIndex] = `A: ${response}`;
        return newHistory;
      });
    } catch (error) {
      console.error('Error processing query:', error);
      setChatHistory(prev => {
        const newHistory = [...prev];
        newHistory[placeholderIndex] = 'A: Error processing query. Please try again.';
        return newHistory;
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="bg-gray-100 p-4 rounded-t-lg">
        <h2 className="text-xl font-semibold">{initialContent.title}</h2>
      </div>
      <div ref={chatContainerRef} className="flex-grow overflow-y-auto p-4 space-y-4">
        {chatHistory.map((message, index) => (
          <div
            key={index}
            className={`p-3 rounded-lg ${message.startsWith('Q:') ? 'bg-blue-100 ml-auto' : 'bg-gray-100'} max-w-3/4`}>
            {message}
          </div>
        ))}
      </div>
      <form onSubmit={handleSubmit} className="p-4 bg-white border-t">
        <div className="flex space-x-2">
          <input
            type="text"
            value={userQuery}
            onChange={e => setUserQuery(e.target.value)}
            placeholder="Enter your query..."
            className="flex-grow p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            disabled={isLoading}
          />
          <button
            type="submit"
            className={`bg-blue-500 text-white px-4 py-2 rounded-lg hover:bg-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
              isLoading ? 'opacity-50 cursor-not-allowed' : ''
            }`}
            disabled={isLoading}>
            {isLoading ? 'Sending...' : 'Send'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default ChatWindow;
