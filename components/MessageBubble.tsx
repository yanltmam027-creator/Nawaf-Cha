
import React, { useState, useEffect } from 'react';
import { Message, ThemeSettings } from '../types';
import { SHAPES } from '../constants';

interface MessageBubbleProps {
  message: Message;
  appLogo?: string;
  theme: ThemeSettings;
}

const MessageBubble: React.FC<MessageBubbleProps> = ({ message, appLogo, theme }) => {
  const isUser = message.role === 'user';
  const isArabic = /[\u0600-\u06FF]/.test(message.content);
  const [copyFeedback, setCopyFeedback] = useState(false);
  const [downloadFeedback, setDownloadFeedback] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setVisible(true);
  }, []);

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopyFeedback(true);
    setTimeout(() => setCopyFeedback(false), 2000);
  };

  const handleDownload = async (url: string) => {
    try {
      setDownloadFeedback(true);
      const response = await fetch(url);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `nawaf-ai-${Date.now()}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
      setTimeout(() => setDownloadFeedback(false), 2000);
    } catch (error) {
      console.error("Download failed", error);
      setDownloadFeedback(false);
    }
  };

  const getIconClass = (icon: string) => {
    switch(theme.iconStyle) {
      case 'OUTLINE': return `far fa-${icon}`;
      case 'DUO': return `fas fa-${icon} opacity-80`;
      default: return `fas fa-${icon}`;
    }
  };

  const renderContent = (content: string) => {
    if (!content) return null;
    const parts = content.split(/(```[\s\S]*?```)/g);
    return parts.map((part, index) => {
      if (part.startsWith('```')) {
        const match = part.match(/```(\w*)\n?([\s\S]*?)```/);
        const lang = match ? match[1] : '';
        const code = match ? match[2] : '';
        return (
          <div key={index} className="my-6 rounded-2xl overflow-hidden border border-white/10 bg-black/40 shadow-xl luxe-glass">
            <div className="flex items-center justify-between px-6 py-3 bg-white/5">
              <span className="text-[10px] font-black uppercase tracking-widest text-cyan-400">{lang || 'logic'}</span>
              <button onClick={() => handleCopy(code)} className="text-slate-400 hover:text-white transition-colors">
                <i className={`fas ${copyFeedback ? 'fa-check text-green-400' : 'fa-copy'} text-xs`}></i>
              </button>
            </div>
            <pre className="p-6 overflow-x-auto custom-scrollbar text-[13px] font-mono text-slate-300 leading-relaxed"><code>{code}</code></pre>
          </div>
        );
      }
      return <div key={index} className="whitespace-pre-wrap leading-relaxed py-1 opacity-95">{part}</div>;
    });
  };

  return (
    <div className={`flex w-full ${visible ? 'animate-fade-in' : 'opacity-0'} ${isUser ? 'justify-end' : 'justify-start'}`} dir={isArabic ? 'rtl' : 'ltr'}>
      <div className={`flex max-w-[90%] md:max-w-[80%] ${isUser ? 'flex-row-reverse' : 'flex-row'} items-end gap-4`}>
        <div className={`flex-shrink-0 w-10 h-10 luxe-glass flex items-center justify-center border-white/10 shadow-lg`} style={{ borderRadius: SHAPES[theme.shapePreset] }}>
          {isUser ? <i className={getIconClass('user-astronaut')} style={{ color: 'var(--primary-color)' }}></i> : <img src={appLogo} alt="AI" className="w-6 h-6 object-contain drop-shadow-glow" />}
        </div>
        
        <div className={`flex flex-col gap-2 ${isUser ? 'items-end' : 'items-start'}`}>
          <div className={`relative px-6 py-4 text-[15px] shadow-2xl transition-all font-medium leading-relaxed
            ${isUser 
              ? 'text-white border-white/10' 
              : 'luxe-glass text-slate-200 border-white/5'}`}
            style={{ 
              borderRadius: SHAPES[theme.shapePreset],
              background: isUser ? 'linear-gradient(135deg, var(--primary-color), var(--secondary-color))' : 'var(--glass-bg)',
              borderBottomRightRadius: isUser ? '0px' : SHAPES[theme.shapePreset],
              borderBottomLeftRadius: isUser ? SHAPES[theme.shapePreset] : '0px'
            }}>
            <div className="relative z-10">{renderContent(message.content)}</div>
            
            {!isUser && message.groundingLinks && message.groundingLinks.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {message.groundingLinks.map((link, i) => (
                  <a key={i} href={link.uri} target="_blank" rel="noopener noreferrer" className="text-[9px] bg-white/5 border border-white/10 text-cyan-400 px-3 py-1.5 rounded-full hover:bg-white/10 transition-all flex items-center gap-2 font-black uppercase tracking-widest">
                    <i className={getIconClass('external-link-alt')}></i> {link.title}
                  </a>
                ))}
              </div>
            )}
          </div>
          
          {message.imageUrl && (
            <div className="relative group overflow-hidden border border-white/10 shadow-3xl max-w-xl" style={{ borderRadius: SHAPES[theme.shapePreset] }}>
              <img src={message.imageUrl} alt="AI Art" className="w-full h-auto transition-transform duration-500 group-hover:scale-105" />
              <button 
                onClick={() => handleDownload(message.imageUrl!)}
                className="absolute top-4 right-4 w-10 h-10 luxe-glass flex items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-all duration-300 transform translate-y-2 group-hover:translate-y-0"
                style={{ borderRadius: '12px' }}
                title="حفظ الصورة"
              >
                <i className={`fas ${downloadFeedback ? 'fa-check text-green-400' : 'fa-download'} text-sm`}></i>
              </button>
            </div>
          )}

          {message.videoUrl && (
            <div className="overflow-hidden border border-white/10 shadow-3xl max-w-2xl bg-black" style={{ borderRadius: SHAPES[theme.shapePreset] }}>
              <video src={message.videoUrl} controls className="w-full" />
            </div>
          )}
          
          <div className="text-[9px] opacity-20 px-4 font-black tracking-widest uppercase">
            {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default MessageBubble;
