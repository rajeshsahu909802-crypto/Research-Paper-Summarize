import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { MessageSquareText, Bot, Send, X, Trash2, Loader2 } from 'lucide-react';
import { api, papersApi } from '../services/api';

export default function ResearchChatbot({ mode = 'workspace', defaultPaperId = 'all' }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [papers, setPapers] = useState([]);
  const [paperScope, setPaperScope] = useState(defaultPaperId);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      text:
        mode === 'public'
          ? 'Hi! Ask me how Research Paper Summarizer handles PDF/URL uploads, evidence verification, or exports.'
          : 'Hi! Ask any question about your uploaded research papers and I will answer using verified source quotes.',
      citations: [],
    },
  ]);

  const scrollRef = useRef(null);

  useEffect(() => {
    setPaperScope(defaultPaperId);
  }, [defaultPaperId]);

  useEffect(() => {
    if (open && mode === 'workspace') {
      papersApi
        .list({ limit: 25 })
        .then((data) => setPapers(data.papers || []))
        .catch(() => setPapers([]));
    }
  }, [open, mode]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open]);

  const sendMessage = async (questionText) => {
    const q = String(questionText || input).trim();
    if (!q || sending) return;

    setInput('');
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: q, citations: [] }]);
    setSending(true);

    try {
      const endpoint = mode === 'public' ? '/chat/public' : '/chat/ask';
      const payload = mode === 'public' ? { question: q } : { question: q, paperId: paperScope };
      const res = await api.post(endpoint, payload);
      const data = res.data.data;

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.answer,
          citations: data.citations || [],
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: err.message || 'Unable to answer right now. Check your AI provider configuration.',
          citations: [],
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 px-4 py-3 rounded-full bg-navy-900 hover:bg-blue-700 text-white shadow-xl border border-white/15 transition"
        aria-label="Open Research Assistant Chatbot"
      >
        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
        <MessageSquareText className="w-5 h-5" />
        <span className="text-xs font-bold tracking-wide">Ask Research AI</span>
      </button>
    );
  }

  return (
    <div className="fixed bottom-5 right-5 z-40 w-[calc(100vw-2rem)] sm:w-96 bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden max-h-[560px]">
      <div className="px-4 py-3 bg-navy-900 text-white flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold truncate">Research Paper Assistant</p>
            <p className="text-[11px] text-blue-200 truncate">
              {mode === 'public' ? 'Website Guide & FAQ' : 'Evidence-Backed Paper Q&A'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              setMessages([
                {
                  id: `clear-${Date.now()}`,
                  role: 'assistant',
                  text: 'Chat cleared. What would you like to ask?',
                  citations: [],
                },
              ])
            }
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
            aria-label="Clear chat"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
            aria-label="Close chat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {mode === 'workspace' && papers.length > 0 && (
        <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
          <span className="text-[11px] font-bold text-slate-500 shrink-0">Paper:</span>
          <select
            value={paperScope}
            onChange={(e) => setPaperScope(e.target.value)}
            className="flex-1 text-xs bg-white border border-slate-200 rounded-lg px-2 py-1 text-navy-900 font-medium truncate"
          >
            <option value="all">Latest / All Papers</option>
            {papers.map((p) => (
              <option key={p._id} value={p._id}>
                {p.title.slice(0, 44)}
              </option>
            ))}
          </select>
        </div>
      )}

      <div ref={scrollRef} className="flex-1 p-3.5 space-y-3 overflow-y-auto bg-slate-50/70 min-h-[240px] max-h-[340px]">
        {messages.map((msg) => (
          <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-blue-600 text-white rounded-br-sm'
                  : 'bg-white text-slate-700 border border-slate-200 rounded-bl-sm shadow-sm'
              }`}
            >
              <div className="whitespace-pre-line">{msg.text}</div>
              {msg.citations?.length > 0 && (
                <div className="mt-2 pt-2 border-t border-slate-100 space-y-1.5">
                  {msg.citations.map((c, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => c.paperId && navigate(`/papers/${c.paperId}`)}
                      className="w-full text-left p-2 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-100 transition"
                    >
                      <div className="flex items-center justify-between text-[10px] font-bold text-blue-800">
                        <span>{c.section || 'Source'}</span>
                        <span>
                          Page {c.page ?? 'N/A'} · {c.verificationStatus}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 italic line-clamp-2 mt-0.5">“{c.quote}”</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        {sending && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
            Searching evidence…
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={mode === 'public' ? 'Ask about features, URLs, verification…' : 'Ask about findings, methods, p-values…'}
          className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-blue-600"
        />
        <button
          type="submit"
          disabled={sending}
          className="p-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
          aria-label="Send message"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
