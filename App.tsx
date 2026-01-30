
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Message, Language, ChatSession, ImageSize, ThemeSettings } from './types';
import { geminiService } from './services/geminiService';
import { THEMES, SHAPES } from './constants';
import MessageBubble from './components/MessageBubble';
import ChatInput from './components/ChatInput';
import { GoogleGenAI, LiveServerMessage, Modality, Blob } from '@google/genai';

const DEFAULT_LOGO = "https://i.postimg.cc/JnJ6zGP3/Chat-GPT-Image-24-dysmbr-2025-12-33-01-s.png";

// Audio Utilities for Live API
function encode(bytes: Uint8Array) {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

async function decodeAudioData(data: Uint8Array, ctx: AudioContext, sampleRate: number, numChannels: number): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);
  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

function createBlob(data: Float32Array): Blob {
  const l = data.length;
  const int16 = new Int16Array(l);
  for (let i = 0; i < l; i++) {
    int16[i] = data[i] * 32768;
  }
  return {
    data: encode(new Uint8Array(int16.buffer)),
    mimeType: 'audio/pcm;rate=16000',
  };
}

const App: React.FC = () => {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [language, setLanguage] = useState<Language>('ar');
  const [appLogo, setAppLogo] = useState(DEFAULT_LOGO);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isLiveActive, setIsLiveActive] = useState(false);
  
  // Theme State
  const [theme, setTheme] = useState<ThemeSettings>({
    colorPreset: 'CYBER',
    shapePreset: 'ROUNDED',
    iconStyle: 'DUO'
  });

  const chatEndRef = useRef<HTMLDivElement>(null);
  
  // Live API Refs
  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const sessionRef = useRef<any>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    const savedSessions = localStorage.getItem('nawaf_chat_sessions_v5');
    const savedLogo = localStorage.getItem('nawaf_custom_logo_v5');
    const savedTheme = localStorage.getItem('nawaf_theme_settings');
    
    if (savedSessions) {
      try {
        const parsed = JSON.parse(savedSessions);
        setSessions(parsed);
        if (parsed.length > 0) setCurrentSessionId(parsed[0].id);
      } catch (e) { console.error(e); }
    }
    
    if (savedLogo && savedLogo !== "https://i.ibb.co/C3Y4p12/Nawaf-Chat-Logo-New.png") {
      setAppLogo(savedLogo);
    }
    if (savedTheme) {
      try { setTheme(JSON.parse(savedTheme)); } catch (e) { console.error(e); }
    }
  }, []);

  useEffect(() => {
    localStorage.setItem('nawaf_chat_sessions_v5', JSON.stringify(sessions));
    localStorage.setItem('nawaf_custom_logo_v5', appLogo);
    localStorage.setItem('nawaf_theme_settings', JSON.stringify(theme));
    
    const preset = THEMES[theme.colorPreset];
    const shape = SHAPES[theme.shapePreset];
    document.documentElement.style.setProperty('--primary-color', preset.primary);
    document.documentElement.style.setProperty('--secondary-color', preset.secondary);
    document.documentElement.style.setProperty('--bg-color', preset.bg);
    document.documentElement.style.setProperty('--glass-bg', preset.glass);
    document.documentElement.style.setProperty('--radius-ui', shape);
  }, [sessions, appLogo, theme]);

  const currentSession = sessions.find(s => s.id === currentSessionId);
  const messages = currentSession?.messages || [];

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  // Fix: Added missing toggleSidebar and toggleSettings functions
  const toggleSidebar = useCallback(() => setIsSidebarOpen(prev => !prev), []);
  const toggleSettings = useCallback(() => setIsSettingsOpen(prev => !prev), []);

  const stopLiveSession = useCallback(() => {
    if (sessionRef.current) {
      sessionRef.current.close();
      sessionRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (inputAudioContextRef.current) inputAudioContextRef.current.close();
    if (outputAudioContextRef.current) outputAudioContextRef.current.close();
    
    sourcesRef.current.forEach(source => source.stop());
    sourcesRef.current.clear();
    
    setIsLiveActive(false);
  }, []);

  const startLiveSession = useCallback(async () => {
    try {
      setIsLiveActive(true);
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY! });
      
      inputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      outputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-12-2025',
        callbacks: {
          onopen: () => {
            const source = inputAudioContextRef.current!.createMediaStreamSource(stream);
            const scriptProcessor = inputAudioContextRef.current!.createScriptProcessor(4096, 1, 1);
            scriptProcessor.onaudioprocess = (e) => {
              const inputData = e.inputBuffer.getChannelData(0);
              const pcmBlob = createBlob(inputData);
              sessionPromise.then(session => session.sendRealtimeInput({ media: pcmBlob }));
            };
            source.connect(scriptProcessor);
            scriptProcessor.connect(inputAudioContextRef.current!.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
            const audioData = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
            if (audioData && outputAudioContextRef.current) {
              const ctx = outputAudioContextRef.current;
              nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
              const buffer = await decodeAudioData(decode(audioData), ctx, 24000, 1);
              const source = ctx.createBufferSource();
              source.buffer = buffer;
              source.connect(ctx.destination);
              source.start(nextStartTimeRef.current);
              nextStartTimeRef.current += buffer.duration;
              sourcesRef.current.add(source);
              source.onended = () => sourcesRef.current.delete(source);
            }
            if (message.serverContent?.interrupted) {
              sourcesRef.current.forEach(s => s.stop());
              sourcesRef.current.clear();
              nextStartTimeRef.current = 0;
            }
          },
          onclose: () => stopLiveSession(),
          onerror: (e) => {
            console.error("Live Audio Error:", e);
            stopLiveSession();
          }
        },
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } }
          },
          systemInstruction: "أنت مساعد نواف الذكي، تحدث بصوت طبيعي وودود باللغة العربية. تذكر دائماً أن نواف من شركة الغامض ستور هو من طورك."
        }
      });

      sessionRef.current = await sessionPromise;
    } catch (err) {
      console.error("Failed to start live session:", err);
      setIsLiveActive(false);
    }
  }, [stopLiveSession]);

  const handleSendMessage = useCallback(async (content: string, imageAttachment?: { data: string; mimeType: string; preview: string }, options: any = {}) => {
    let activeId = currentSessionId;
    if (!activeId) {
      activeId = Date.now().toString();
      const newSession: ChatSession = { id: activeId, title: content ? content.substring(0, 20) : 'Nawaf AI', messages: [], lastUpdated: Date.now() };
      setSessions(prev => [newSession, ...prev]);
      setCurrentSessionId(activeId);
    }

    const userMessage: Message = { id: Date.now().toString(), role: 'user', content, timestamp: Date.now(), userImageUrl: imageAttachment?.preview };
    setSessions(prev => prev.map(s => s.id === activeId ? { ...s, messages: [...s.messages, userMessage], title: s.messages.length === 0 ? content.substring(0, 20) : s.title } : s));

    setIsLoading(true);
    try {
      const result = options.animateVideo && imageAttachment 
        ? { text: language === 'ar' ? 'تم تحريك الصورة بنجاح بواسطة نواف!' : 'Animate complete by Nawaf!', videoUrl: await geminiService.generateVideo(imageAttachment.preview, content) }
        : await geminiService.sendMessage(content, messages, imageAttachment, options);

      const aiMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: result.text,
        imageUrl: result.imageUrl,
        videoUrl: result.videoUrl,
        groundingLinks: result.groundingLinks,
        timestamp: Date.now(),
      };
      setSessions(prev => prev.map(s => s.id === activeId ? { ...s, messages: [...s.messages, aiMessage] } : s));
    } catch (error: any) {
      console.error(error);
      // Fix: Handle key selection resets based on coding guidelines
      if (error?.message?.includes("403") || error?.message?.includes("Requested entity was not found.")) {
        await window.aistudio.openSelectKey();
      }
    } finally {
      setIsLoading(false);
    }
  }, [currentSessionId, messages, language]);

  return (
    <div className="flex h-screen overflow-hidden text-slate-100 bg-[var(--bg-color)] font-sans">
      
      {/* Dynamic Background */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full opacity-20 blur-[120px]" style={{ background: THEMES[theme.colorPreset].primary }}></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] rounded-full opacity-20 blur-[120px]" style={{ background: THEMES[theme.colorPreset].secondary }}></div>
      </div>

      <aside className={`fixed lg:relative inset-y-0 right-0 z-50 w-72 bg-black/40 backdrop-blur-3xl border-l border-white/5 transition-transform duration-500 lg:translate-x-0 ${isSidebarOpen ? 'translate-x-0' : 'translate-x-full'}`}>
        <div className="flex flex-col h-full p-6">
          <div className="flex items-center gap-4 mb-10 px-2">
            <div className="w-12 h-12 luxe-glass flex items-center justify-center border-white/10 overflow-hidden" style={{ borderRadius: SHAPES[theme.shapePreset] }}>
              <img src={appLogo} alt="Logo" className="w-full h-full object-cover drop-shadow-glow" />
            </div>
            <div>
              <h1 className="text-lg font-black tracking-tighter text-white leading-none">نواف شات</h1>
              <span className="text-[8px] font-bold uppercase tracking-[0.2em] text-cyan-400 opacity-60">Al-Ghamid Store</span>
            </div>
          </div>

          <button onClick={() => { setSessions([]); setCurrentSessionId(null); }} className="w-full py-3 mb-6 flex items-center justify-center gap-2 text-xs font-black uppercase tracking-widest bg-white/5 hover:bg-white/10 transition-all border border-white/5" style={{ borderRadius: SHAPES[theme.shapePreset] }}>
            <i className="fas fa-plus"></i> {language === 'ar' ? 'جلسة جديدة' : 'New Session'}
          </button>

          <div className="flex-grow overflow-y-auto custom-scrollbar space-y-2">
            {sessions.map(s => (
              <div key={s.id} onClick={() => { setCurrentSessionId(s.id); setIsSidebarOpen(false); }} className={`p-3 cursor-pointer transition-all border ${currentSessionId === s.id ? 'bg-white/10 border-white/20' : 'hover:bg-white/5 border-transparent text-slate-500'}`} style={{ borderRadius: SHAPES[theme.shapePreset] }}>
                <span className="text-xs truncate block font-bold">{s.title}</span>
              </div>
            ))}
          </div>

          <div className="mt-auto space-y-4 pt-6 border-t border-white/5">
            <button onClick={toggleSettings} className="w-full py-3 flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-white transition-all">
              <i className="fas fa-cog"></i> {language === 'ar' ? 'الإعدادات والمظهر' : 'Appearance'}
            </button>
            <div className="flex flex-col items-center gap-1">
              <p className="text-[7px] text-center text-slate-600 font-bold uppercase tracking-[0.3em]">صممه نواف</p>
              <p className="text-[7px] text-center text-slate-600 font-bold uppercase tracking-[0.3em]">Al-Ghamid Store</p>
            </div>
          </div>
        </div>
      </aside>

      <main className="flex-grow relative flex flex-col h-screen z-10">
        <header className="flex items-center justify-between px-6 py-4 border-b border-white/5 backdrop-blur-md bg-black/10">
          <div className="flex items-center gap-4">
            <button onClick={toggleSidebar} className="lg:hidden w-10 h-10 luxe-glass rounded-xl flex items-center justify-center text-cyan-400">
              <i className="fas fa-bars"></i>
            </button>
            <h2 className="text-xs font-black uppercase tracking-widest text-slate-400">
              {currentSession?.title || 'Nawaf AI'}
            </h2>
          </div>
          <div className="flex items-center gap-4">
            {isLiveActive && (
              <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/20 px-4 py-1.5 rounded-full animate-pulse">
                <div className="w-2 h-2 bg-red-500 rounded-full"></div>
                <span className="text-[10px] font-black uppercase tracking-widest text-red-500">Live Voice Active</span>
              </div>
            )}
            <div className="hidden md:flex flex-col items-end">
              <span className="text-[10px] font-black text-white">صممه نواف</span>
              <span className="text-[8px] text-cyan-400 opacity-60">Al-Ghamid Store Elite</span>
            </div>
            <div className="w-10 h-10 luxe-glass flex items-center justify-center" style={{ borderRadius: SHAPES[theme.shapePreset] }}>
              <i className="fas fa-user-shield text-cyan-400"></i>
            </div>
          </div>
        </header>

        <div className="flex-grow overflow-y-auto custom-scrollbar px-6 py-10">
          <div className="max-w-4xl mx-auto space-y-8">
            {messages.length === 0 ? (
              <div className="h-[60vh] flex flex-col items-center justify-center text-center animate-fade-in">
                <div className="w-32 h-32 mb-8 luxe-glass flex items-center justify-center overflow-hidden border-white/10" style={{ borderRadius: SHAPES[theme.shapePreset] }}>
                  <img src={appLogo} alt="Logo" className="w-full h-full object-cover drop-shadow-[0_0_30px_rgba(0,242,255,0.3)]" />
                </div>
                <h1 className="text-4xl md:text-6xl font-black mb-4 tracking-tighter">مرحباً بك في ذكاء نواف.</h1>
                <p className="text-slate-500 max-w-lg mx-auto">تواصل مع أقوى نماذج الذكاء الاصطناعي بتصميم فريد من نوعه من ابتكار نواف من شركة الغامض ستور.</p>
              </div>
            ) : (
              messages.map(msg => <MessageBubble key={msg.id} message={msg} appLogo={appLogo} theme={theme} />)
            )}
            {isLoading && (
              <div className="flex gap-2 p-4 luxe-glass w-max animate-pulse" style={{ borderRadius: SHAPES[theme.shapePreset] }}>
                <div className="w-2 h-2 bg-cyan-400 rounded-full"></div>
                <div className="w-2 h-2 bg-purple-500 rounded-full delay-75"></div>
                <div className="w-2 h-2 bg-blue-500 rounded-full delay-150"></div>
              </div>
            )}
            <div ref={chatEndRef} className="h-20" />
          </div>
        </div>

        <ChatInput 
          onSend={handleSendMessage} 
          onVoiceStart={isLiveActive ? stopLiveSession : startLiveSession} 
          disabled={isLoading} 
          language={language} 
          theme={theme} 
          isLive={isLiveActive}
        />
      </main>

      {isSettingsOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/80 backdrop-blur-xl animate-fade-in">
          <div className="w-full max-w-md luxe-glass border-white/10 p-8" style={{ borderRadius: SHAPES[theme.shapePreset] }}>
            <div className="flex justify-between items-center mb-8">
              <h3 className="text-xl font-black uppercase tracking-widest text-white">المظهر والإعدادات</h3>
              <button onClick={toggleSettings} className="text-slate-400 hover:text-white transition-all"><i className="fas fa-times text-xl"></i></button>
            </div>

            <div className="space-y-8">
              <section>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-4 block">لون الواجهة</label>
                <div className="grid grid-cols-4 gap-3">
                  {(Object.keys(THEMES) as Array<keyof typeof THEMES>).map(k => (
                    <button key={k} onClick={() => setTheme(t => ({ ...t, colorPreset: k }))} className={`h-12 rounded-xl transition-all border-2 ${theme.colorPreset === k ? 'border-white scale-110 shadow-lg' : 'border-transparent opacity-60'}`} style={{ backgroundColor: THEMES[k].primary }}></button>
                  ))}
                </div>
              </section>

              <section>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-4 block">شكل الواجهة</label>
                <div className="flex gap-4">
                  {(Object.keys(SHAPES) as Array<keyof typeof SHAPES>).map(k => (
                    <button key={k} onClick={() => setTheme(t => ({ ...t, shapePreset: k }))} className={`flex-grow py-3 px-4 border text-[10px] font-black uppercase tracking-widest transition-all ${theme.shapePreset === k ? 'bg-white text-black border-white' : 'border-white/10 text-slate-400'}`} style={{ borderRadius: SHAPES[k] }}>
                      {k}
                    </button>
                  ))}
                </div>
              </section>

              <div className="pt-6 border-t border-white/5 flex flex-col items-center gap-2">
                <p className="text-[9px] font-black text-cyan-400">تطبيق نواف - شركة الغامض ستور</p>
                <button onClick={() => setLanguage(l => l === 'ar' ? 'en' : 'ar')} className="px-6 py-2 bg-white/5 rounded-full text-[10px] font-black uppercase tracking-widest hover:bg-white/10">
                  {language === 'ar' ? 'Switch to English' : 'تغيير للغة العربية'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
