
import { GoogleGenAI, GenerateContentResponse, Type, Modality } from "@google/genai";
import { Message, ImageSize } from "../types";
import { SYSTEM_INSTRUCTIONS } from "../constants";

export interface AIResponse {
  text: string;
  imageUrl?: string;
  videoUrl?: string;
  groundingLinks?: { title: string; uri: string }[];
}

class GeminiService {
  /**
   * Always create a fresh instance right before the call to ensure 
   * we use the most current API key from the environment.
   */
  private createAI() {
    return new GoogleGenAI({ apiKey: process.env.API_KEY! });
  }

  async sendMessage(
    message: string, 
    history: Message[], 
    imageAttachment?: { data: string; mimeType: string },
    options: { 
      useSearch?: boolean; 
      useMaps?: boolean; 
      genImage?: boolean; 
      imageSize?: ImageSize;
      editImage?: boolean;
    } = {}
  ): Promise<AIResponse> {
    // 1. Image Generation (Pro Model) - Requires Paid Key Selection
    if (options.genImage) {
      if (!(await window.aistudio.hasSelectedApiKey())) {
        await window.aistudio.openSelectKey();
      }
      
      const ai = this.createAI();
      const response = await ai.models.generateContent({
        model: 'gemini-3-pro-image-preview',
        contents: { parts: [{ text: message }] },
        config: {
          imageConfig: { aspectRatio: "1:1", imageSize: options.imageSize || "1K" }
        }
      });
      
      let img = "";
      for (const part of response.candidates[0].content.parts) {
        if (part.inlineData) img = `data:image/png;base64,${part.inlineData.data}`;
      }
      return { text: response.text || "تم توليد الصورة بنجاح.", imageUrl: img };
    }

    const ai = this.createAI();

    // 2. Maps Grounding (Gemini 2.5 Flash)
    if (options.useMaps) {
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: message,
        config: { tools: [{ googleMaps: {} }] },
      });
      const links = response.candidates?.[0]?.groundingMetadata?.groundingChunks
        ?.filter(c => c.maps)
        .map(c => ({ title: c.maps?.title || "رابط خرائط", uri: c.maps?.uri || "" })) || [];
      return { text: response.text || "", groundingLinks: links };
    }

    // 3. Search Grounding (Gemini 3 Flash)
    if (options.useSearch) {
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: message,
        config: { tools: [{ googleSearch: {} }] },
      });
      const links = response.candidates?.[0]?.groundingMetadata?.groundingChunks
        ?.filter(c => c.web)
        .map(c => ({ title: c.web?.title || "مصدر خارجي", uri: c.web?.uri || "" })) || [];
      return { text: response.text || "", groundingLinks: links };
    }

    // 4. Image Editing or Standard Chat (Gemini 2.5 Flash Image)
    const model = 'gemini-2.5-flash-image';
    const contents: any[] = history.slice(-20).map(msg => ({
      role: msg.role === 'user' ? 'user' : 'model',
      parts: [
        ...(msg.userImageUrl ? [{ inlineData: { data: msg.userImageUrl.split(',')[1], mimeType: "image/jpeg" } }] : []),
        { text: msg.content }
      ]
    }));

    const currentParts: any[] = [];
    if (imageAttachment) {
      currentParts.push({ inlineData: { data: imageAttachment.data, mimeType: imageAttachment.mimeType } });
    }
    currentParts.push({ text: message });
    contents.push({ role: 'user', parts: currentParts });

    const response = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTIONS,
        temperature: 0.7,
      },
    });

    let text = response.text || "";
    let img = "";
    if (response.candidates?.[0]?.content?.parts) {
      for (const part of response.candidates[0].content.parts) {
        if (part.inlineData) img = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
      }
    }
    return { text, imageUrl: img || undefined };
  }

  // Fix: Updated model to 'veo-3.1-fast-generate-preview' as per coding guidelines
  async generateVideo(imagePreview: string, prompt: string, ratio: '16:9' | '9:16' = '16:9'): Promise<string> {
    if (!(await window.aistudio.hasSelectedApiKey())) {
      await window.aistudio.openSelectKey();
    }
    
    const ai = this.createAI();
    let operation = await ai.models.generateVideos({
      model: 'veo-3.1-fast-generate-preview',
      prompt: prompt || 'Animate this image in a cinematic way',
      image: {
        imageBytes: imagePreview.split(',')[1],
        mimeType: imagePreview.split(';')[0].split(':')[1],
      },
      config: { numberOfVideos: 1, resolution: '720p', aspectRatio: ratio }
    });

    while (!operation.done) {
      await new Promise(resolve => setTimeout(resolve, 10000));
      operation = await ai.operations.getVideosOperation({ operation });
    }

    const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
    const res = await fetch(`${downloadLink}&key=${process.env.API_KEY}`);
    if (!res.ok) throw new Error("فشل تحميل الفيديو. يرجى التأكد من صلاحيات مفتاح API.");
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  }
}

export const geminiService = new GeminiService();
