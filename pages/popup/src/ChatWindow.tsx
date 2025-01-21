import 'katex/dist/katex.min.css';
import './Typing.css';
import React, { useReducer, useMemo, useCallback, useRef, useEffect, useState } from 'react';
import type { JinaAIResponse } from '@extension/shared';
import debounce from 'lodash/debounce';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { InlineMath, BlockMath } from 'react-katex';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { useTheme } from './useTheme';

interface ChatWindowProps {
  initialContent: JinaAIResponse;
  initialQueries: string[];
}

interface ChatMessage {
  id: string;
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

const truncateTitle = (title: string, maxLength = 50): string => {
  return title.length > maxLength ? title.slice(0, maxLength) + '...' : title;
};

function Typing() {
  return (
    <div className="typing_indicator flex flex-row gap-2 h-7 px-3 rounded-full bg-gray-100 justify-center items-center w-min">
      <div className="typing_dot bg-gray-300 rounded-full h-2 w-2"></div>
      <div className="typing_dot bg-gray-300 rounded-full h-2 w-2"></div>
      <div className="typing_dot bg-gray-300 rounded-full h-2 w-2"></div>
    </div>
  );
}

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

type ChatState = {
  chatHistory: ChatMessage[];
  userQuery: string;
  isLoading: boolean;
  isQueriesExpanded: boolean;
  historyIndex: number;
  error: string | null;
};

type ChatAction =
  | { type: 'SET_USER_QUERY'; payload: string }
  | { type: 'ADD_MESSAGE'; payload: ChatMessage }
  | { type: 'UPDATE_MESSAGE'; payload: { id: string; content: string } }
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'TOGGLE_QUERIES' }
  | { type: 'SET_HISTORY_INDEX'; payload: number }
  | { type: 'SET_ERROR'; payload: string | null };

const chatReducer = (state: ChatState, action: ChatAction): ChatState => {
  switch (action.type) {
    case 'SET_USER_QUERY':
      return { ...state, userQuery: action.payload };
    case 'ADD_MESSAGE':
      return { ...state, chatHistory: [...state.chatHistory, action.payload] };
    case 'UPDATE_MESSAGE':
      return {
        ...state,
        chatHistory: state.chatHistory.map(msg =>
          msg.id === action.payload.id ? { ...msg, content: action.payload.content } : msg,
        ),
      };
    case 'SET_LOADING':
      return { ...state, isLoading: action.payload };
    case 'TOGGLE_QUERIES':
      return { ...state, isQueriesExpanded: !state.isQueriesExpanded };
    case 'SET_HISTORY_INDEX':
      return { ...state, historyIndex: action.payload };
    case 'SET_ERROR':
      return { ...state, error: action.payload };
    default:
      return state;
  }
};

const ChatWindow: React.FC<ChatWindowProps> = ({ initialContent, initialQueries }) => {
  const [state, dispatch] = useReducer(chatReducer, {
    chatHistory: initialContent.title
      ? [
          { id: 'initial-system', type: 'system', content: truncateTitle(initialContent.title) },
          ...initialContent.chatHistory.messages.map((msg, index) => ({ ...msg, id: `initial-${index}` })),
        ]
      : initialContent.chatHistory.messages.map((msg, index) => ({ ...msg, id: `initial-${index}` })),
    userQuery: '',
    isLoading: false,
    isQueriesExpanded: true,
    historyIndex: -1,
    error: null,
  });
  const { theme } = useTheme();
  const [queriesHeight, setQueriesHeight] = useState(0);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const queriesContainerRef = useRef<HTMLDivElement>(null);
  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!state.userQuery.trim() || state.isLoading) return;
      dispatch({ type: 'SET_LOADING', payload: true });

      const userMessageId = Date.now().toString();
      const aiMessageId = (Date.now() + 1).toString();

      dispatch({ type: 'ADD_MESSAGE', payload: { id: userMessageId, type: 'user', content: state.userQuery } });
      dispatch({ type: 'ADD_MESSAGE', payload: { id: aiMessageId, type: 'ai', content: '' } });
      dispatch({ type: 'SET_USER_QUERY', payload: '' });

      try {
        const response = await new Promise<string | { error: string }>(resolve => {
          chrome.runtime.sendMessage(
            { action: 'processUserQuery', query: state.userQuery, context: initialContent.content },
            response => {
              resolve(response);
            },
          );
        });

        if (typeof response === 'string') {
          dispatch({ type: 'UPDATE_MESSAGE', payload: { id: aiMessageId, content: response } });
        } else {
          dispatch({ type: 'SET_ERROR', payload: response.error });
        }
      } catch (error) {
        console.error('Error processing query:', error);
        dispatch({ type: 'SET_ERROR', payload: 'Error processing query. Please try again.' });
      } finally {
        dispatch({ type: 'SET_LOADING', payload: false });
        dispatch({ type: 'SET_HISTORY_INDEX', payload: -1 });
      }
    },
    [state.userQuery, state.isLoading, initialContent.content],
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e as unknown as React.FormEvent);
    }
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const userMessages = state.chatHistory.filter(msg => msg.type === 'user');

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (state.historyIndex < userMessages.length - 1) {
        const newIndex = state.historyIndex + 1;
        dispatch({ type: 'SET_HISTORY_INDEX', payload: newIndex });
        dispatch({ type: 'SET_USER_QUERY', payload: userMessages[userMessages.length - 1 - newIndex].content });
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (state.historyIndex > -1) {
        const newIndex = state.historyIndex - 1;
        dispatch({ type: 'SET_HISTORY_INDEX', payload: newIndex });
        dispatch({
          type: 'SET_USER_QUERY',
          payload: newIndex === -1 ? '' : userMessages[userMessages.length - 1 - newIndex].content,
        });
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
    dispatch({ type: 'TOGGLE_QUERIES' });
    if (!state.isQueriesExpanded && queriesContainerRef.current) {
      setQueriesHeight(queriesContainerRef.current.scrollHeight);
    } else {
      setQueriesHeight(20);
    }
  };

  const handleQueryClick = (query: string) => {
    dispatch({ type: 'SET_USER_QUERY', payload: query });
    dispatch({ type: 'TOGGLE_QUERIES' }); // Hide queries when one is selected
  };

  useEffect(() => {
    debouncedAdjustTextareaHeight();
  }, [state.userQuery, debouncedAdjustTextareaHeight]);

  return (
    <div className={`flex flex-col h-full ${theme === 'dark' ? 'dark' : ''}`}>
      <div
        className="flex-grow overflow-y-auto p-4 bg-white dark:bg-gray-900 transition-all duration-300 ease-in-out"
        ref={chatContainerRef}
        style={{ height: `calc(100% - ${queriesHeight + 40}px)` }}>
        {state.chatHistory.map((message, index) => (
          <div
            key={index}
            className={`mb-4 ${
              message.type === 'user' ? 'text-right' : message.type === 'system' ? 'text-center' : 'text-left'
            }`}>
            <div
              className={`inline-block max-w-[95%] p-2 rounded-lg ${
                message.type === 'user'
                  ? 'bg-blue-500 text-white'
                  : message.type === 'system'
                    ? 'bg-gray-100 dark:bg-gray-700 text-black dark:text-white text-lg font-bold'
                    : 'bg-gray-200 dark:bg-gray-600 text-black dark:text-white'
              }`}>
              {message.type === 'ai' && message.content === '' ? (
                <Typing />
              ) : (
                <ReactMarkdown
                  components={markdownComponents}
                  remarkPlugins={[remarkMath]}
                  rehypePlugins={[rehypeKatex]}>
                  {message.content}
                </ReactMarkdown>
              )}
            </div>
          </div>
        ))}
        {state.error && <div className="text-red-500 mb-4">Error: {state.error}</div>}
      </div>
      <div className="p-4 border-t dark:border-gray-700">
        <div
          className="mb-4 transition-all duration-300 ease-in-out"
          style={{ maxHeight: state.isQueriesExpanded ? '200px' : '40', overflow: 'hidden' }}>
          <button
            onClick={toggleQueriesExpanded}
            className="w-full px-3 py-2 bg-gray-200 text-gray-700 rounded-lg text-sm hover:bg-gray-300 transition-colors">
            {state.isQueriesExpanded ? 'Hide Suggested Queries' : 'Show Suggested Queries'}
          </button>
          {state.isQueriesExpanded && initialQueries.length > 0 && (
            <div className="p-2 flex flex-wrap gap-2 overflow-y-auto" style={{ maxHeight: '146px' }}>
              {initialQueries.map((query, index) => (
                <button
                  key={index}
                  onClick={() => handleQueryClick(query)}
                  className="px-3 py-1 bg-white dark:bg-gray-600 text-gray-700 dark:text-gray-200 rounded-lg text-sm hover:bg-gray-200 dark:hover:bg-gray-500 transition-colors">
                  {query}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="p-4 border-t dark:border-gray-700">
          <form onSubmit={handleSubmit} className="flex items-center">
            <textarea
              ref={textareaRef}
              className="flex-grow p-2 border rounded-lg resize-none"
              rows={1}
              value={state.userQuery}
              onChange={e => dispatch({ type: 'SET_USER_QUERY', payload: e.target.value })}
              onKeyDown={handleKeyDown}
              onKeyUp={handleKeyUp}
              placeholder="Type your message..."
            />
            <button
              type="submit"
              className="ml-2 px-4 py-2 bg-blue-500 text-white rounded-lg disabled:bg-gray-400"
              disabled={state.isLoading || !state.userQuery.trim()}>
              {state.isLoading ? 'Sending...' : 'Send'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default ChatWindow;
