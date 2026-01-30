
import React, { useState, useRef, useEffect } from 'react';
import { ThemeSettings, Message, Language } from '../types';
import { SHAPES, THEMES } from '../constants';
import { geminiService } from '../services/geminiService';

interface FloatingChatProps {
  theme: ThemeSettings;
  language: Language;
  appLogo: string;
}

const FloatingChat: React.FC<FloatingChatProps> = ({ theme, language, appLogo }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [position, setPosition] = useState({ x: 30, y: 30 }); // Bottom-Right offsets
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: input,
      timestamp: Date.now()
    };

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    try {
      const response = await geminiService.sendMessage(userMsg.content, messages);
      const aiMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: response.text,
        timestamp: Date.now()
      };
      setMessages(prev => [...prev, aiMsg]);
    } catch (error) {
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed z-[9999] pointer-events-none inset-0 overflow-hidden">
      {/* Floating Button */}
      <div 
        className="absolute pointer-events-auto cursor-pointer group"
        style={{ bottom: position.y, right: position.x }}
        onClick={() => setIsOpen(!isOpen)}
      >
        <div className={`w-16 h-16 bg-black/40 backdrop-blur-xl border border-white/10 flex items-center justify-center shadow-2xl transition-all duration-500 hover:scale-110 active:scale-95 overflow-hidden`}
             style={{ borderRadius: SHAPES[theme.shapePreset], boxShadow: `0 0 20px ${THEMES[theme.colorPreset].primary}44` }}>
          <img src={appLogo} alt="Orbit" className="w-full h-full object-cover group-hover:rotate-12 transition-transform" />
          {!isOpen && (
            <div className="absolute inset-0 border-2 border-cyan-400/50 animate-ping" style={{ borderRadius: SHAPES[theme.shapePreset] }}></div>
          )}
        </div>
      </div>

      {/* Mini Chat Window */}
      {isOpen && (
        <div 
          className="absolute pointer-events-auto flex flex-col luxe-glass border-white/10 shadow-3xl animate-fade-in overflow-hidden"
          style={{ 
            bottom: position.y + 80, 
            right: position.x, 
            width: '350px', 
            height: '500px', 
            borderRadius: SHAPES[theme.shapePreset],
            maxHeight: 'calc(100vh - 120px)'
          }}
        >
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-white/5 bg-white/5">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></span>
              <span className="text-[10px] font-black uppercase tracking-widest text-white">Nawaf Orbit AI</span>
            </div>
            <button onClick={() => setIsOpen(false)} className="text-slate-400 hover:text-white"><i className="fas fa-times"></i></button>
          </div>

          {/* Messages Area */}
          <div className="flex-grow overflow-y-auto p-4 custom-scrollbar space-y-4 bg-black/20">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-4">
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-widest">
                  {language === 'ar' ? 'تحدث مع مساعد نواف الذكي' : 'Talk to Nawaf Assistant'}
                </p>
                <p className="text-[9px] text-slate-600 mt-2 font-black uppercase">Al-Ghamid Store Elite</p>
              </div>
            ) : (
              messages.map(msg => (
                <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div 
                    className={`max-w-[85%] p-3 text-[13px] leading-relaxed ${msg.role === 'user' ? 'bg-gradient-to-br from-cyan-600 to-blue-700 text-white' : 'bg-white/10 text-slate-200'}`}
                    style={{ borderRadius: SHAPES[theme.shapePreset], borderBottomRightRadius: msg.role === 'user' ? '4px' : SHAPES[theme.shapePreset], borderBottomLeftRadius: msg.role === 'assistant' ? '4px' : SHAPES[theme.shapePreset] }}
                  >
                    {msg.content}
                  </div>
                </div>
              ))
            )}
            {isLoading && (
              <div className="flex justify-start">
                <div className="bg-white/5 p-3 rounded-2xl flex gap-1">
                  <div className="w-1 h-1 bg-cyan-400 rounded-full animate-bounce"></div>
                  <div className="w-1 h-1 bg-cyan-400 rounded-full animate-bounce [animation-delay:0.2s]"></div>
                  <div className="w-1 h-1 bg-cyan-400 rounded-full animate-bounce [animation-delay:0.4s]"></div>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Input Area */}
          <form onSubmit={handleSend} className="p-3 border-t border-white/5 bg-black/40">
            <div className="flex items-center gap-2 bg-white/5 p-2 rounded-2xl border border-white/5 focus-within:border-cyan-500/50 transition-all">
              <input 
                type="text" 
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={language === 'ar' ? 'اكتب هنا...' : 'Type here...'}
                className="flex-grow bg-transparent border-none focus:outline-none text-[12px] text-white px-2"
              />
              <button type="submit" disabled={!input.trim() || isLoading} className="w-8 h-8 rounded-xl bg-white text-black flex items-center justify-center transition-transform active:scale-90 disabled:opacity-30">
                <i className="fas fa-paper-plane text-[10px]"></i>
              </button>
            </div>
            <p className="text-[8px] text-center mt-2 text-slate-700 font-black uppercase tracking-tighter">Powered by Al-Ghamid Store</p>
          </form>
        </div>
      )}
    </div>
  );
};

export default FloatingChat;
