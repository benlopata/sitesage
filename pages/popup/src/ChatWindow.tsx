import 'katex/dist/katex.min.css';
import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import type { JinaAIResponse } from '@extension/shared';
import debounce from 'lodash/debounce';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { InlineMath, BlockMath } from 'react-katex';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';

interface ChatWindowProps {
  initialContent: JinaAIResponse;
  initialQueries: string[];
}

interface ChatMessage {
  type: 'user' | 'ai' | 'system';
  content: string;
}

interface ElementStyleMapping {
  [key: string]: string;
}

type ExtendedComponents = Components & {
  math: React.ComponentType<{ value?: string }>;
};

const elementStyles: ElementStyleMapping = {
  h1: 'text-2xl font-bold mt-6 mb-4',
  h2: 'text-xl font-semibold mt-5 mb-3',
  h3: 'text-lg font-medium mt-4 mb-2',
  h4: 'text-base font-medium mt-3 mb-2',
  h5: 'text-sm font-medium mt-3 mb-2',
  h6: 'text-sm font-medium mt-3 mb-2',
  p: 'mb-4',
  ul: 'list-disc pl-5 mb-4',
  ol: 'list-decimal pl-5 mb-4',
  li: 'mb-2',
  a: 'text-blue-600 hover:underline',
  blockquote: 'border-l-4 border-gray-300 pl-4 italic my-4',
  pre: 'mb-4',
  hr: 'my-8 border-t border-gray-300',
};

const truncateTitle = (title: string, maxLength: number = 50): string => {
  if (title.length <= maxLength) return title;
  return title.substring(0, maxLength - 3) + '...';
};

type CodeBlockProps = {
  inline?: boolean;
  className?: string;
  children: React.ReactNode;
  [key: string]: unknown;
};

const CodeBlock: React.FC<CodeBlockProps> = ({ inline, className, children, ...props }) => {
  const match = /language-(\w+)/.exec(className || '');
  return !inline && match ? (
    <SyntaxHighlighter style={vscDarkPlus} language={match[1]} PreTag="div" {...props}>
      {String(children).replace(/\n$/, '')}
    </SyntaxHighlighter>
  ) : (
    <code className={className} {...props}>
      {children}
    </code>
  );
};

type CustomComponentProps = {
  children?: React.ReactNode;
  [key: string]: unknown;
};

function createComponent(tag: keyof JSX.IntrinsicElements, className: string) {
  const Component = ({ children, ...props }: CustomComponentProps) =>
    React.createElement(tag, { className, ...props }, children);
  Component.displayName = `md-${tag.charAt(0).toUpperCase() + tag.slice(1)}`;
  return Component;
}

const LatexRenderer: React.FC<{ value?: string }> = ({ value }) => {
  if (typeof value !== 'string') {
    console.warn('LatexRenderer received non-string value:', value);
    return null;
  }

  const isBlock = value.includes('\n');
  return isBlock ? <BlockMath math={value} /> : <InlineMath math={value} />;
};

const markdownComponents: ExtendedComponents = {
  ...Object.entries(elementStyles).reduce(
    (acc, [tag, className]) => ({
      ...acc,
      [tag]: createComponent(tag as keyof JSX.IntrinsicElements, className),
    }),
    {} as Components,
  ),
  code: CodeBlock as Components['code'],
  math: LatexRenderer,
};

const ChatWindow: React.FC<ChatWindowProps> = ({ initialContent, initialQueries }) => {
  const [userQuery, setUserQuery] = useState<string>('');
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>(() => {
    const messages = initialContent.chatHistory.messages || [];
    if (initialContent.title) {
      const titleMessage: ChatMessage = {
        type: 'system',
        content: truncateTitle(initialContent.title),
      };
      return [titleMessage, ...messages];
    }
    return messages;
  });
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isQueriesExpanded, setIsQueriesExpanded] = useState<boolean>(true);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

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
          { action: 'processUserQuery', query: userQuery, context: initialContent.content },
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

  const toggleQueriesExpanded = () => {
    setIsQueriesExpanded(prev => !prev);
  };

  useEffect(() => {
    debouncedAdjustTextareaHeight();
  }, [userQuery, debouncedAdjustTextareaHeight]);

  return (
    <div className="flex flex-col h-full">
      <div className="flex-grow overflow-y-auto p-4" ref={chatContainerRef}>
        {chatHistory.map((message, index) => (
          <div
            key={index}
            className={`mb-4 ${
              message.type === 'user' ? 'text-right' : message.type === 'system' ? 'text-center' : 'text-left'
            }`}>
            <div
              className={`inline-block max-w-[90%] p-2 rounded-lg ${
                message.type === 'user'
                  ? 'bg-blue-500 text-white'
                  : message.type === 'system'
                    ? 'bg-gray-100 text-black text-lg font-bold'
                    : 'bg-gray-200 text-black'
              }`}>
              <ReactMarkdown components={markdownComponents} remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                {message.content}
              </ReactMarkdown>{' '}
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
