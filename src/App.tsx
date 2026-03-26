import React, { useState, useRef, useEffect } from 'react';
import { Upload, Camera, Send, Loader2, CheckCircle2, Key } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI } from '@google/genai';

declare global {
  interface Window {
    aistudio?: {
      hasSelectedApiKey: () => Promise<boolean>;
      openSelectKey: () => Promise<void>;
    };
  }
}

const HEROES = [
  { id: 'dr_guardian', name: 'Dr. Guardian', image: '/Dr._Guardian_202603251556.jpeg', role: 'Nhà Thuốc' },
  { id: 'shield_maiden', name: 'Shield Maiden', image: '/Shield_Maiden_202603251557.jpeg', role: 'Tiêm Chủng' },
  { id: 'insight', name: 'Insight', image: '/Insight_202603251557.jpeg', role: 'Xét Nghiệm' },
  { id: 'fortitude', name: 'Fortitude', image: '/Fortitude_202603251557.jpeg', role: 'Phòng Khám' },
];

const fileToBase64 = (file: File | Blob): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = error => reject(error);
  });
};

export default function App() {
  const [selectedHero, setSelectedHero] = useState<typeof HEROES[0] | null>(null);
  const [userImage, setUserImage] = useState<File | null>(null);
  const [userImagePreview, setUserImagePreview] = useState<string | null>(null);
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [formData, setFormData] = useState({ name: '', phone: '', email: '', interest: 'Nhà Thuốc' });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [hasKey, setHasKey] = useState(true);

  useEffect(() => {
    const checkKey = async () => {
      if (window.aistudio?.hasSelectedApiKey) {
        const selected = await window.aistudio.hasSelectedApiKey();
        setHasKey(selected);
      }
    };
    checkKey();
  }, []);

  const handleSelectKey = async () => {
    if (window.aistudio?.openSelectKey) {
      await window.aistudio.openSelectKey();
      setHasKey(true);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setUserImage(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setUserImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleGenerate = async () => {
    if (!userImage) return;

    setIsGenerating(true);
    setGeneratedImage(null);
    setSubmitSuccess(false);

    const randomHero = HEROES[Math.floor(Math.random() * HEROES.length)];
    setSelectedHero(randomHero);

    try {
      const userImageBase64Full = await fileToBase64(userImage);
      const userImageBase64 = userImageBase64Full.split(',')[1];

      const heroImageRes = await fetch(randomHero.image);
      if (!heroImageRes.ok) throw new Error("Failed to load hero reference image");
      
      const contentType = heroImageRes.headers.get('content-type');
      if (!contentType || !contentType.startsWith('image/')) {
        throw new Error(`Hình ảnh nhân vật ${randomHero.image} không được tìm thấy. Vui lòng tải các ảnh tham khảo vào thư mục public của ứng dụng.`);
      }

      const heroImageBlob = await heroImageRes.blob();
      const heroImageBase64Full = await fileToBase64(heroImageBlob);
      const heroImageBase64 = heroImageBase64Full.split(',')[1];

      const apiKey = process.env.API_KEY || process.env.GEMINI_API_KEY;
      if (!apiKey) {
        throw new Error("API key is missing. Please select an API key.");
      }

      const ai = new GoogleGenAI({ apiKey });

      const prompt = `You are an expert photo editing AI. Take the face from the 'user image' and seamlessly blend it onto the body of the superhero in the 'hero image'. Maintain the hero image's costume, pose, and background. The final image should look like the user IS the superhero. Ensure the skin tones match and the blending is natural.`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-image-preview',
        contents: {
          parts: [
            { text: prompt },
            { inlineData: { data: userImageBase64, mimeType: userImage.type || 'image/jpeg' } },
            { inlineData: { data: heroImageBase64, mimeType: heroImageBlob.type || 'image/png' } }
          ]
        }
      });

      let generatedBase64 = '';
      for (const part of response.candidates?.[0]?.content?.parts || []) {
        if (part.inlineData) {
          generatedBase64 = part.inlineData.data;
          break;
        }
      }

      if (!generatedBase64) {
        throw new Error('Failed to generate image from AI response');
      }

      setGeneratedImage(`data:image/jpeg;base64,${generatedBase64}`);
    } catch (error: any) {
      console.error('Generation failed:', error);
      if (error.message?.includes('API key not valid') || error.message?.includes('Requested entity was not found')) {
         alert('API Key is invalid or not found. Please select a valid API key.');
         setHasKey(false);
      } else {
         alert(`Có lỗi xảy ra khi tạo ảnh: ${error.message || 'Vui lòng thử lại.'}`);
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const res = await fetch('/api/submit-lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });
      
      if (res.ok) {
        setSubmitSuccess(true);
      }
    } catch (error) {
      console.error('Submission failed:', error);
      alert('Có lỗi xảy ra khi gửi thông tin. Vui lòng thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!hasKey) {
    return (
      <div className="min-h-screen flex items-center justify-center comic-bg p-4">
        <div className="comic-panel p-8 text-center max-w-md w-full">
          <div className="w-20 h-20 bg-red-600 text-white rounded-full flex items-center justify-center mx-auto mb-6 border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
            <Key className="w-10 h-10" />
          </div>
          <h2 className="text-4xl font-display uppercase mb-4 text-yellow-400 comic-title">Yêu cầu API Key</h2>
          <p className="text-black font-bold mb-6 text-lg">
            Ứng dụng này sử dụng mô hình tạo ảnh AI cao cấp yêu cầu Google Cloud API key trả phí.
            <br/><br/>
            <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" rel="noreferrer" className="text-blue-700 hover:underline font-black">Tìm hiểu thêm về thanh toán</a>
          </p>
          <button 
            onClick={handleSelectKey} 
            className="w-full bg-blue-600 hover:bg-blue-700 text-white px-6 py-4 font-display text-2xl comic-button transition-colors"
          >
            Chọn API Key
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen comic-bg font-sans text-black">
      {/* Header */}
      <header className="bg-red-600 border-b-4 border-black sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="bg-white p-2 border-2 border-black rounded-lg shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
              <img src="/FPT-Retail-Ngang.png" alt="FPT Retail Logo" className="h-10 object-contain" onError={(e) => { e.currentTarget.src = 'https://picsum.photos/seed/fpt/100/40'; }} />
            </div>
            <h1 className="text-3xl font-display text-white comic-title hidden sm:block">Trung Tâm Sức Khoẻ Long Châu</h1>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-16">
        
        {/* Hero Section */}
        <section className="text-center space-y-6 max-w-3xl mx-auto comic-panel p-8 mt-8 bg-white">
          <motion.h2 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-5xl md:text-6xl font-display text-yellow-400 comic-title"
          >
            Bạn Cũng Có Thể Trở Thành <br className="hidden md:block" />
            <span className="text-blue-600">Người Hùng Bảo Vệ Sức Khoẻ!</span>
          </motion.h2>
          <motion.p 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-xl font-bold text-black uppercase"
          >
            Tải ảnh của bạn lên và chọn nhân vật để hóa thân!
          </motion.p>
        </section>

        <div className="grid lg:grid-cols-2 gap-12 items-start mt-12">
          {/* Left Column: Upload & Select */}
          <div className="space-y-8 comic-panel p-6 sm:p-8">
            
            {/* Upload */}
            <div className="space-y-4">
              <h3 className="text-2xl font-display uppercase flex items-center gap-3">
                <span className="bg-red-600 text-white w-8 h-8 rounded-full flex items-center justify-center text-lg border-2 border-black">1</span>
                Tải ảnh của bạn
              </h3>
              
              <div 
                onClick={() => fileInputRef.current?.click()}
                className={`border-4 border-dashed border-black rounded-xl p-8 text-center cursor-pointer transition-colors ${userImagePreview ? 'bg-yellow-100' : 'bg-slate-100 hover:bg-yellow-50'}`}
              >
                {userImagePreview ? (
                  <div className="space-y-4">
                    <img src={userImagePreview} alt="Preview" className="w-32 h-32 object-cover rounded-full mx-auto border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]" />
                    <p className="text-lg text-red-600 font-bold uppercase">Nhấn để thay đổi ảnh</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="w-16 h-16 bg-blue-600 text-white rounded-full flex items-center justify-center mx-auto border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
                      <Camera className="w-8 h-8" />
                    </div>
                    <div>
                      <p className="text-black font-bold uppercase text-lg">Nhấn để chụp hoặc tải ảnh lên</p>
                      <p className="text-slate-600 font-bold mt-1">Hỗ trợ JPG, PNG</p>
                    </div>
                  </div>
                )}
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  onChange={handleImageUpload} 
                  accept="image/*" 
                  capture="user"
                  className="hidden" 
                />
              </div>
            </div>

            {/* Generate Button */}
            <button
              onClick={handleGenerate}
              disabled={!userImage || isGenerating}
              className="w-full py-4 px-6 bg-red-600 hover:bg-red-700 disabled:bg-slate-400 disabled:cursor-not-allowed text-white font-display text-3xl tracking-wider comic-button flex items-center justify-center gap-3"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-8 h-8 animate-spin" />
                  Đang hoá thân...
                </>
              ) : (
                'Hoá Thân!'
              )}
            </button>
          </div>

          {/* Right Column: Output & Form */}
          <div className="space-y-8">
            
            {/* Output Section */}
            <div className="comic-panel p-6 sm:p-8 min-h-[400px] flex flex-col items-center justify-center relative overflow-hidden bg-white">
              <AnimatePresence mode="wait">
                {isGenerating ? (
                  <motion.div 
                    key="loading"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="text-center space-y-4"
                  >
                    <div className="w-16 h-16 border-8 border-yellow-400 border-t-red-600 rounded-full animate-spin mx-auto"></div>
                    <p className="text-black font-bold uppercase text-xl animate-pulse">AI đang xử lý hình ảnh của bạn...</p>
                  </motion.div>
                ) : generatedImage && selectedHero ? (
                  <motion.div 
                    key="result"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="w-full space-y-6"
                  >
                    <div className="relative group">
                      <img 
                        src={generatedImage} 
                        alt="Generated Hero" 
                        className="w-full h-auto rounded-xl border-4 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]"
                      />
                      <div className="absolute top-4 right-4 bg-yellow-400 text-black font-display px-4 py-2 text-2xl border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] transform rotate-3">
                        {selectedHero.name}
                      </div>
                      <div className="absolute bottom-4 left-4 bg-blue-600 text-white font-display px-4 py-2 text-xl border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] transform -rotate-2">
                        {selectedHero.role}
                      </div>
                    </div>
                    
                    <button 
                      onClick={() => {
                        const a = document.createElement('a');
                        a.href = generatedImage;
                        a.download = `long-chau-hero-${selectedHero.id}.jpg`;
                        a.click();
                      }}
                      className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white font-display text-2xl comic-button flex items-center justify-center gap-2"
                    >
                      <Upload className="w-6 h-6" />
                      Tải ảnh xuống
                    </button>
                  </motion.div>
                ) : (
                  <motion.div 
                    key="empty"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="text-center text-slate-400 space-y-4"
                  >
                    <div className="w-24 h-24 bg-slate-100 rounded-full flex items-center justify-center mx-auto border-4 border-black border-dashed">
                      <Camera className="w-10 h-10 text-slate-400" />
                    </div>
                    <p className="text-slate-500 font-bold uppercase">Ảnh hoá thân của bạn sẽ xuất hiện ở đây</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Lead Form */}
            {generatedImage && (
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="comic-panel p-6 sm:p-8 bg-blue-50"
              >
                <h3 className="text-3xl font-display uppercase text-black mb-6 comic-title">Liên Hệ Với Long Châu</h3>
                
                {submitSuccess ? (
                  <motion.div 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-green-400 border-4 border-black p-6 rounded-xl text-center space-y-2 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]"
                  >
                    <CheckCircle2 className="w-12 h-12 text-white mx-auto" />
                    <p className="font-display text-2xl uppercase text-black">Gửi thông tin thành công!</p>
                    <p className="text-black font-bold">Chúng tôi sẽ liên hệ với bạn trong thời gian sớm nhất.</p>
                  </motion.div>
                ) : (
                  <form onSubmit={handleFormSubmit} className="space-y-4">
                    <div>
                      <label className="block text-sm font-bold text-black uppercase mb-1">Họ và Tên</label>
                      <input 
                        type="text" 
                        required
                        value={formData.name}
                        onChange={e => setFormData({...formData, name: e.target.value})}
                        className="w-full px-4 py-3 rounded-lg border-2 border-black focus:ring-0 focus:border-blue-600 outline-none font-bold bg-white"
                        placeholder="Nhập họ và tên"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-black uppercase mb-1">Số Điện Thoại</label>
                      <input 
                        type="tel" 
                        required
                        value={formData.phone}
                        onChange={e => setFormData({...formData, phone: e.target.value})}
                        className="w-full px-4 py-3 rounded-lg border-2 border-black focus:ring-0 focus:border-blue-600 outline-none font-bold bg-white"
                        placeholder="Nhập số điện thoại"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-black uppercase mb-1">Email</label>
                      <input 
                        type="email" 
                        required
                        value={formData.email}
                        onChange={e => setFormData({...formData, email: e.target.value})}
                        className="w-full px-4 py-3 rounded-lg border-2 border-black focus:ring-0 focus:border-blue-600 outline-none font-bold bg-white"
                        placeholder="Nhập địa chỉ email"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-black uppercase mb-1">Tôi muốn tìm hiểu thêm về</label>
                      <select 
                        value={formData.interest}
                        onChange={e => setFormData({...formData, interest: e.target.value})}
                        className="w-full px-4 py-3 rounded-lg border-2 border-black focus:ring-0 focus:border-blue-600 outline-none font-bold bg-white"
                      >
                        <option value="Nhà Thuốc">Nhà Thuốc</option>
                        <option value="Tiêm Chủng">Tiêm Chủng</option>
                        <option value="Xét Nghiệm">Xét Nghiệm</option>
                        <option value="Phòng Khám">Phòng Khám</option>
                      </select>
                    </div>
                    <button 
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full py-4 px-6 bg-yellow-400 hover:bg-yellow-500 disabled:bg-slate-400 text-black font-display text-2xl comic-button flex items-center justify-center gap-2 mt-4"
                    >
                      {isSubmitting ? <Loader2 className="w-6 h-6 animate-spin" /> : <Send className="w-6 h-6" />}
                      Gửi Thông Tin
                    </button>
                  </form>
                )}
              </motion.div>
            )}

          </div>
        </div>
      </main>
    </div>
  );
}

