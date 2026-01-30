
export type Role = 'user' | 'assistant';

export interface Message {
  id: string;
  role: Role;
  content: string;
  timestamp: number;
  imageUrl?: string; 
  videoUrl?: string;
  userImageUrl?: string;
  groundingLinks?: { title: string; uri: string }[];
  isThinking?: boolean;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  lastUpdated: number;
}

export type Language = 'ar' | 'en';
export type ImageSize = '1K' | '2K' | '4K';

export interface ThemeSettings {
  colorPreset: 'CYBER' | 'GOLD' | 'EMERALD' | 'ROSE';
  shapePreset: 'ROUNDED' | 'SHARP' | 'BUBBLE';
  iconStyle: 'SOLID' | 'OUTLINE' | 'DUO';
}
