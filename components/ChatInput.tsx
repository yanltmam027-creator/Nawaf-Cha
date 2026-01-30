
import React, { useState, useRef, useEffect } from 'react';
import { ImageSize, ThemeSettings } from '../types';
import { SHAPES } from '../constants';

interface ChatInputProps {
  onSend: (message: string, image?: { data: string; mimeType: string; preview: string }, options?: any) => void;
  onVoiceStart: () => void;
  disabled?: boolean;
  language: 'ar' | 'en';
  theme: ThemeSettings;
  isLive?: boolean;
}

const ChatInput: React.FC<ChatInputProps> = ({ onSend, onVoiceStart, disabled, language, theme, isLive }) => {
  const [input, setInput] = useState('');
  const [selectedImage, setSelectedImage] = useState<{ data: string; mimeType: string; preview: string } | null>(null);
  const [useSearch, setUseSearch] = useState(false);
  const [useMaps, setUseMaps] = useState(false);
  const [genImage, setGenImage] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);
  
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if ((input.trim() || selectedImage) && !disabled) {
      onSend(input.trim(), selectedImage || undefined, { 
        useSearch, useMaps, genImage, animateVideo: isAnimating 
      });
      setInput('');
      setSelectedImage(null);
      setGenImage(false);
      setIsAnimating(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setSelectedImage({
          data: (reader.result as string).split(',')[1],
          mimeType: file.type,
          preview: reader.result as string
        });
      };
      reader.readAsDataURL(file);
    }
  };

  const getIconClass = (icon: string) => {
    switch(theme.iconStyle) {
      case 'OUTLINE': return `far fa-${icon}`;
      case 'DUO': return `fas fa-${icon} opacity-80`;
      default: return `fas fa-${icon}`;
    }
  };

  return (
    <div className="px-6 py-6 z-40">
      <div className="max-w-4xl mx-auto">
        
        {/* Quick Tools */}
        <div className="flex gap-2 mb-4 overflow-x-auto no-scrollbar py-2">
          <button type="button" onClick={() => setUseSearch(!useSearch)} className={`px-4 py-2 text-[9px] font-black uppercase tracking-widest transition-all border ${useSearch ? 'bg-cyan-500 text-black border-cyan-400' : 'luxe-glass text-slate-400 border-white/10 hover:border-white/20'}`} style={{ borderRadius: SHAPES[theme.shapePreset] }}>
            <i className={getIconClass('search')}></i> {language === 'ar' ? 'بحث ذكي' : 'Search'}
          </button>
          <button type="button" onClick={() => setUseMaps(!useMaps)} className={`px-4 py-2 text-[9px] font-black uppercase tracking-widest transition-all border ${useMaps ? 'bg-green-600 text-white border-green-500' : 'luxe-glass text-slate-400 border-white/10 hover:border-white/20'}`} style={{ borderRadius: SHAPES[theme.shapePreset] }}>
            <i className={getIconClass('map-marker-alt')}></i> {language === 'ar' ? 'خرائط' : 'Maps'}
          </button>
          <button type="button" onClick={() => setGenImage(!genImage)} className={`px-4 py-2 text-[9px] font-black uppercase tracking-widest transition-all border ${genImage ? 'bg-purple-600 text-white border-purple-500' : 'luxe-glass text-slate-400 border-white/10 hover:border-white/20'}`} style={{ borderRadius: SHAPES[theme.shapePreset] }}>
            <i className={getIconClass('magic')}></i> {language === 'ar' ? 'توليد هولوجرام' : 'Create'}
          </button>
          {selectedImage && (
            <button type="button" onClick={() => setIsAnimating(!isAnimating)} className={`px-4 py-2 text-[9px] font-black uppercase tracking-widest transition-all border ${isAnimating ? 'bg-blue-600 text-white border-blue-500' : 'luxe-glass text-slate-400 border-white/10 hover:border-white/20'}`} style={{ borderRadius: SHAPES[theme.shapePreset] }}>
              <i className={getIconClass('play')}></i> {language === 'ar' ? 'تحريك' : 'Animate'}
            </button>
          )}
        </div>

        {selectedImage && (
          <div className="mb-4 flex gap-4 animate-fade-in">
            <div className="relative p-1 bg-white/10 rounded-xl">
              <img src={selectedImage.preview} alt="preview" className="h-20 rounded-lg" />
              <button type="button" onClick={() => setSelectedImage(null)} className="absolute -top-2 -right-2 w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center shadow-lg"><i className="fas fa-times text-[10px]"></i></button>
            </div>
          </div>
        )}

        {/* Input Bar */}
        <form onSubmit={handleSubmit} className="flex items-end gap-3 luxe-glass p-3 shadow-2xl transition-all border-white/10 focus-within:border-cyan-500/50" style={{ borderRadius: SHAPES[theme.shapePreset] }}>
          <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/*" className="hidden" />
          <button type="button" onClick={() => fileInputRef.current?.click()} className="flex-shrink-0 w-12 h-12 flex items-center justify-center text-slate-500 hover:text-white transition-all"><i className={`${getIconClass('image')} text-xl`}></i></button>
          
          <textarea 
            ref={textareaRef} 
            rows={1} 
            value={input} 
            onChange={(e) => setInput(e.target.value)} 
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSubmit(); } }} 
            placeholder={isLive ? (language === 'ar' ? 'نواف يستمع إليك الآن...' : 'Nawaf is listening...') : (language === 'ar' ? 'اطلب ما تشاء من ذكاء نواف...' : 'Ask anything...')} 
            disabled={disabled || isLive} 
            className="flex-grow bg-transparent text-slate-100 placeholder-slate-600 focus:outline-none py-3 px-2 resize-none custom-scrollbar text-[15px] font-medium" 
          />
          
          <button 
            type="button" 
            onClick={onVoiceStart} 
            className={`flex-shrink-0 w-12 h-12 flex items-center justify-center transition-all relative ${isLive ? 'text-red-500 scale-125' : 'text-cyan-400 hover:scale-110'}`}
          >
            {isLive && <span className="absolute inset-0 bg-red-500/20 rounded-full animate-ping"></span>}
            <i className={`${getIconClass(isLive ? 'stop-circle' : 'microphone')} text-xl relative z-10`}></i>
          </button>
          
          <button 
            type="submit" 
            disabled={(!input.trim() && !selectedImage) || disabled || isLive} 
            className={`flex-shrink-0 w-12 h-12 flex items-center justify-center transition-all shadow-xl
            ${(!input.trim() && !selectedImage) || disabled || isLive ? 'text-slate-800 bg-white/5 opacity-40' : 'bg-white text-black hover:scale-105 active:scale-95'}`} style={{ borderRadius: `calc(${SHAPES[theme.shapePreset]} * 0.7)` }}>
            {disabled ? <i className="fas fa-circle-notch fa-spin"></i> : <i className={getIconClass('paper-plane')}></i>}
          </button>
        </form>
      </div>
    </div>
  );
};

export default ChatInput;
