import { useState, ReactNode, useEffect, useRef, useMemo } from 'react';
import { useAuth } from './contexts/AuthContext';
import Login from './components/Login';
import { db, collection, query, where, onSnapshot, addDoc, updateDoc, deleteDoc, doc, Timestamp, updateProfile } from './firebase';
import { 
  Zap, 
  Cpu, 
  HardDrive,
  Terminal, 
  Scale, 
  Briefcase, 
  Code2, 
  User as UserIcon, 
  ListFilter, 
  Folder, 
  ChevronRight, 
  Plus, 
  MessageSquare, 
  Layers, 
  Settings,
  Send,
  Loader2,
  ArrowLeft,
  Image as ImageIcon,
  FileText,
  Camera,
  Monitor,
  Mic,
  MicOff,
  Volume2,
  Square,
  X,
  FolderPlus,
  Paperclip,
  Eye,
  Blocks,
  Trash2,
  MoreVertical,
  Edit2,
  Search,
  ExternalLink,
  Github
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { OptimizedImage } from './components/OptimizedImage';
import { sendMessageStream as sendMessageStreamCerebras, generateTitle as generateTitleCerebras, getSmartSuggestions as getSmartSuggestionsCerebras } from './services/cerebras';
import {
  sendMessageStream as sendMessageStreamOffline,
  generateTitle as generateTitleOffline,
  getSmartSuggestions as getSmartSuggestionsOffline,
  DEFAULT_OFFLINE_LLM_MODEL,
  getOfflineModelForEngine
} from './services/offlineLlm';
import Markdown from 'react-markdown';
import { CodePreview } from './components/CodePreview';
import { CodeInput } from './components/CodeInput';

// --- Types ---
type Engine = 'Cerebras' | 'GPT-4' | 'Offline LLM';
type Tab = 'chats' | 'library' | 'models' | 'settings' | 'extensions';
type TtsVoicePreference = 'system' | 'female' | 'male' | 'cute-girl';

interface Message {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
  attachments?: { mimeType: string, data: string, name: string }[];
}

interface ChatItem {
  id: string;
  title: string;
  time: string;
  engine: Engine;
  folder: string;
  thumbnail?: string;
  messages: Message[];
}

// --- Constants ---
const MODELS_LIST = [
  { id: 'Cerebras', name: 'Llama 3.1 8B', desc: 'Ultra-fast inference for real-time collaboration', icon: <Zap size={20} /> },
  { id: 'GPT-4', name: 'Qwen 235B', desc: 'Enterprise intelligence for complex reasoning', icon: <Cpu size={20} /> },
  { id: 'Offline LLM', name: 'Neural Local', desc: 'Secure, offline execution on your hardware', icon: <HardDrive size={20} /> }
];

const EXTENSIONS_LIST = [
  { id: 'google-search', name: 'Neural Search', desc: 'Real-time world knowledge retrieval', icon: <ListFilter size={20} />, author: 'Google' },
  { id: 'code-interpreter', name: 'Logic Node', desc: 'Complex mathematical and logical execution', icon: <Terminal size={20} />, author: 'DEEPTHINK' },
  { id: 'vision', name: 'Vision Engine', desc: 'High-fidelity image and optical analysis', icon: <Eye size={20} />, author: 'DEEPTHINK' },
  { id: 'github', name: 'GitHub Sync', desc: 'Directly push and pull code from your repositories', icon: <Github size={20} />, author: 'GitHub' }
];

const INITIAL_CHATS: ChatItem[] = [
  {
    id: '1',
    title: 'Optimize React components for low-latency data streams',
    time: '2m ago',
    engine: 'Cerebras',
    folder: 'CODING',
    thumbnail: 'https://picsum.photos/seed/coding/100/100',
    messages: [
      { id: 'm1', role: 'user', text: 'How do I optimize React components for low-latency?', timestamp: Date.now() - 120000 },
      { id: 'm2', role: 'model', text: 'To optimize React components for low-latency data streams, you should focus on minimizing re-renders and using efficient data structures. Consider using `React.memo`, `useMemo`, and `useCallback`.', timestamp: Date.now() - 60000 }
    ]
  }
];

// --- Helper Functions ---
function getModelForEngine(engine: Engine): string {
  if (engine === 'GPT-4') return 'qwen-3-235b-a22b-instruct-2507';
  if (engine === 'Offline LLM') return DEFAULT_OFFLINE_LLM_MODEL;
  return 'llama3.1-8b';
}

function getOfflineModel(engine: Engine): string {
  return getOfflineModelForEngine(engine);
}

function cleanModelResponse(text: string): string {
  return text.split('[SUGGESTIONS:')[0].trim();
}

function isErrorLikeModelResponse(text: string): boolean {
  return /^error\s*:/i.test(cleanModelResponse(text));
}

function getCommonMessageSmartReplies(message: string): string[] | null {
  const normalized = message.trim().toLowerCase();
  if (!normalized) return null;
  if (/^(hi|hello|hey|yo|good\s*(morning|afternoon|evening))\b/.test(normalized)) {
    return ['Help me write a professional email', 'Explain this code in simple terms', 'Create a step-by-step plan'];
  }
  if (/\b(thanks|thank you|thx)\b/.test(normalized)) {
    return ['Summarize what we did', 'What should I do next?', 'Turn this into a template'];
  }
  return null;
}

function getSmartTonePromptForCommonMessage(message: string, displayName?: string | null): string {
  const normalized = message.trim().toLowerCase();
  const isCommon = /^(hi|hello|hey|yo)\b|\b(thanks|thank you|thx|help|assist|support|bye|goodbye|see you)\b/.test(normalized);
  const safeName = (displayName || '').trim();
  const nameInstruction = safeName ? `Address the user by their name "${safeName}" once.` : '';
  const baseInstruction = 'Give a smart, direct, useful answer. Keep it short: 2-4 sentences max.';
  
  if (!isCommon) return `${message}\n\n${baseInstruction}`.trim();
  return `${message}\n\n${baseInstruction} Be friendly and natural. ${nameInstruction}`.trim();
}

// --- Main App Component ---
export default function App() {
  const { user, loading: authLoading, logout } = useAuth();
  const isLocalGuest = user?.uid === 'guest-local';
  
  // UI State
  const [activeEngine, setActiveEngine] = useState<Engine>('Cerebras');
  const [activeTab, setActiveTab] = useState<Tab>('chats');
  const [chats, setChats] = useState<ChatItem[]>(INITIAL_CHATS);
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [isEditingFolders, setIsEditingFolders] = useState(false);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [attachments, setAttachments] = useState<{ mimeType: string, data: string, name: string }[]>([]);
  const [showMediaOverlay, setShowMediaOverlay] = useState(false);
  const [mediaMode, setMediaMode] = useState<'camera' | 'screen' | null>(null);
  const [isDarkMode, setIsDarkMode] = useState(() => {
    const saved = localStorage.getItem('isDarkMode');
    return saved !== null ? JSON.parse(saved) : true;
  });
  const [chatToDelete, setChatToDelete] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  
  // Profile & Settings
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [newDisplayName, setNewDisplayName] = useState(user?.displayName || '');
  const [isBrowserOnline, setIsBrowserOnline] = useState<boolean>(() => navigator.onLine);
  
  // Voice State
  const [isListening, setIsListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [speechSynthesisSupported, setSpeechSynthesisSupported] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [ttsVoicePreference, setTtsVoicePreference] = useState<TtsVoicePreference>(() => {
    const saved = localStorage.getItem('ttsVoicePreference');
    return saved === 'female' || saved === 'male' || saved === 'system' || saved === 'cute-girl' ? saved : 'system';
  });
  
  // Refs
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const speechRecognitionRef = useRef<any>(null);

  // --- Effects ---
  useEffect(() => {
    if (isDarkMode) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
    localStorage.setItem('isDarkMode', JSON.stringify(isDarkMode));
  }, [isDarkMode]);

  useEffect(() => {
    const handleOnline = () => setIsBrowserOnline(true);
    const handleOffline = () => setIsBrowserOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Sync Chats
  useEffect(() => {
    if (!user || isLocalGuest) return;
    const chatsQuery = query(collection(db, 'chats'), where('userId', '==', user.uid));
    const unsubscribe = onSnapshot(chatsQuery, (snapshot) => {
      const chatData: ChatItem[] = [];
      snapshot.forEach((doc: any) => {
        const data = doc.data();
        chatData.push({
          id: doc.id,
          ...data,
          time: data.updatedAt?.toDate?.()?.toLocaleString?.() || 'Just now'
        } as ChatItem);
      });
      chatData.sort((a, b) => {
        const timeA = (a as any).updatedAt?.toDate?.()?.getTime?.() || 0;
        const timeB = (b as any).updatedAt?.toDate?.()?.getTime?.() || 0;
        return timeB - timeA;
      });
      setChats(chatData);
    });
    return () => unsubscribe();
  }, [user, isLocalGuest]);

  // Speech Recognition Setup
  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setSpeechSupported(false);
      return;
    }
    setSpeechSupported(true);
    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';
    recognition.onresult = (event: any) => {
      let interimTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          setInputText(prev => prev + event.results[i][0].transcript);
        } else {
          interimTranscript += event.results[i][0].transcript;
        }
      }
    };
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);
    speechRecognitionRef.current = recognition;
  }, []);

  // Speech Synthesis Setup
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setSpeechSynthesisSupported(false);
      return;
    }
    setSpeechSynthesisSupported(true);
    const loadVoices = () => setAvailableVoices(window.speechSynthesis.getVoices());
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
      window.speechSynthesis.cancel();
    };
  }, []);

  // --- Handlers ---
  const handleNewSession = async () => {
    if (!user) return;
    const newChat: any = {
      userId: user.uid,
      title: `New Session`,
      engine: activeEngine,
      folder: selectedFolder?.toUpperCase() || 'WORK',
      messages: [],
      updatedAt: Timestamp.now()
    };
    if (isLocalGuest) {
      const id = `guest-${Date.now()}`;
      setChats(prev => [{ id, ...newChat, time: 'Just now' }, ...prev]);
      setSelectedChatId(id);
    } else {
      const docRef = await addDoc(collection(db, 'chats'), newChat);
      setSelectedChatId(docRef.id);
    }
    setActiveTab('chats');
  };

  const activeChat = chats.find(c => c.id === selectedChatId);

  const handleSendMessage = async (overrideText?: string) => {
    const textToSend = overrideText || inputText;
    if (!textToSend.trim() && attachments.length === 0 || !selectedChatId || isTyping) return;
    
    setIsTyping(true);
    setInputText('');
    const userMsg: Message = { id: Date.now().toString(), role: 'user', text: textToSend, timestamp: Date.now(), attachments: [...attachments] };
    const updatedMessages = [...(activeChat?.messages || []), userMsg];
    
    // Optimistic Update
    if (isLocalGuest) {
      setChats(prev => prev.map(c => c.id === selectedChatId ? { ...c, messages: updatedMessages } : c));
    } else {
      await updateDoc(doc(db, 'chats', selectedChatId), { messages: updatedMessages, updatedAt: Timestamp.now() });
    }
    setAttachments([]);

    const historyItems = updatedMessages.map(m => ({
      role: m.role === 'model' ? 'assistant' as const : 'user' as const,
      content: m.text
    }));

    try {
      const modelId = (Date.now() + 1).toString();
      let fullResponse = '';
      const stream = activeEngine === 'Offline LLM' 
        ? sendMessageStreamOffline(textToSend, historyItems, [], activeEngine, [], getModelForEngine(activeEngine))
        : sendMessageStreamCerebras(textToSend, historyItems, [], activeEngine, [], getModelForEngine(activeEngine));

      for await (const chunk of stream) {
        fullResponse += chunk;
        setChats(prev => prev.map(chat => chat.id === selectedChatId ? {
          ...chat,
          messages: chat.messages.some(m => m.id === modelId)
            ? chat.messages.map(m => m.id === modelId ? { ...m, text: fullResponse } : m)
            : [...chat.messages, { id: modelId, role: 'model', text: fullResponse, timestamp: Date.now() }]
        } : chat));
      }
      
      if (!isLocalGuest) {
        await updateDoc(doc(db, 'chats', selectedChatId), { 
          messages: [...updatedMessages, { id: modelId, role: 'model', text: fullResponse, timestamp: Date.now() }],
          updatedAt: Timestamp.now()
        });
      }
    } catch (error) {
      console.error(error);
    } finally {
      setIsTyping(false);
    }
  };

  const handleSpeakMessage = (msg: Message) => {
    if (!speechSynthesisSupported) return;
    if (speakingMessageId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingMessageId(null);
    } else {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(msg.text);
      utterance.onend = () => setSpeakingMessageId(null);
      setSpeakingMessageId(msg.id);
      window.speechSynthesis.speak(utterance);
    }
  };

  // --- Render Helpers ---
  if (authLoading) return <div className="h-screen w-full flex items-center justify-center bg-[#050505]"><Loader2 className="animate-spin text-primary" size={40} /></div>;
  if (!user) return <Login />;

  const conversationStarters = ['Explain quantum computing in 3 sentences', 'Write a React hook for debouncing', 'Draft a professional resignation email', 'Help me plan a budget trip to Japan'];

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-[#050505] font-sans text-slate-200">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-72 flex-col border-r border-[#1e293b]/50 glass shrink-0">
        <header className="p-6">
          <div className="flex items-center gap-3 mb-8">
            <div className="bg-primary p-2 rounded-xl text-white shadow-lg shadow-primary/20">
              <Zap size={24} fill="currentColor" />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tighter italic text-glow">DEEPTHINK</h1>
              <p className="text-[10px] font-bold text-primary tracking-widest uppercase">Intelligence Pro</p>
            </div>
          </div>
          <button onClick={handleNewSession} className="w-full flex items-center justify-center gap-2 bg-primary text-white py-3 rounded-xl font-bold text-sm shadow-lg shadow-primary/20 hover:opacity-90 active:scale-95 transition-all">
            <Plus size={18} strokeWidth={3} />
            <span>New Session</span>
          </button>
        </header>

        <nav className="flex-1 overflow-y-auto px-4 py-2 space-y-6">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-4 ml-2">Navigation</p>
            <div className="space-y-1">
              <SidebarNavLink active={activeTab === 'chats'} onClick={() => setActiveTab('chats')} icon={<MessageSquare size={18} />} label="Conversations" />
              <SidebarNavLink active={activeTab === 'library'} onClick={() => setActiveTab('library')} icon={<Folder size={18} />} label="Vault" />
              <SidebarNavLink active={activeTab === 'extensions'} onClick={() => setActiveTab('extensions')} icon={<Blocks size={18} />} label="Marketplace" />
              <SidebarNavLink active={activeTab === 'models'} onClick={() => setActiveTab('models')} icon={<Layers size={18} />} label="AI Models" />
            </div>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-4 ml-2">Workspaces</p>
            <div className="space-y-1">
              {['Work', 'Coding', 'Personal'].map(folder => (
                <SidebarFolderLink key={folder} active={selectedFolder === folder} onClick={() => setSelectedFolder(selectedFolder === folder ? null : folder)} label={folder} count={chats.filter(c => c.folder === folder.toUpperCase()).length} />
              ))}
            </div>
          </div>
        </nav>

        <footer className="p-4 border-t border-[#1e293b]/50">
          <button onClick={() => setActiveTab('settings')} className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-white/5 transition-all text-slate-400 hover:text-white">
            <div className="size-8 rounded-full overflow-hidden border border-white/10 bg-slate-800 flex items-center justify-center">
               <OptimizedImage src={user.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.uid}`} alt="User" width={32} height={32} />
            </div>
            <div className="flex-1 text-left min-w-0">
              <p className="text-xs font-bold truncate">{user.displayName || user.email}</p>
              <p className="text-[9px] opacity-60 uppercase font-black">Pro Member</p>
            </div>
            <Settings size={16} />
          </button>
        </footer>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 bg-[#050505] relative">
        <AnimatePresence mode="wait">
          {selectedChatId && activeChat ? (
            <motion.div key="chat" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col h-full bg-grid">
              <header className="flex items-center gap-4 border-b border-[#1e293b]/30 bg-[#050505]/50 px-6 py-4 backdrop-blur-xl shrink-0">
                <button onClick={() => setSelectedChatId(null)} className="md:hidden text-slate-400 hover:text-white"><ArrowLeft size={24} /></button>
                <div className="flex-1 min-w-0">
                  <h2 className="font-bold text-lg truncate text-glow">{activeChat.title}</h2>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold text-primary uppercase tracking-widest">{activeChat.engine}</span>
                    <span className="size-1 rounded-full bg-slate-700"></span>
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{activeChat.folder}</span>
                  </div>
                </div>
                <div className="flex gap-2">
                   <button onClick={() => setChatToDelete(activeChat.id)} className="p-2 hover:bg-red-500/10 text-slate-400 hover:text-red-500 rounded-lg transition-colors"><Trash2 size={18} /></button>
                </div>
              </header>

              <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 md:p-10 space-y-8 no-scrollbar">
                {activeChat.messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center space-y-12">
                     <div className="size-24 bg-primary/10 rounded-[2rem] flex items-center justify-center text-primary shadow-2xl border border-primary/20 animate-pulse"><Zap size={48} /></div>
                     <div className="space-y-2">
                        <h3 className="text-3xl font-black italic tracking-tighter">Initiate Thought Process</h3>
                        <p className="text-slate-400 text-sm max-w-sm mx-auto">Select a prompt below or type your inquiry to begin high-fidelity generation.</p>
                     </div>
                     <div className="grid grid-cols-1 md:grid-cols-2 gap-3 w-full max-w-2xl">
                        {conversationStarters.map(s => <button key={s} onClick={() => setInputText(s)} className="text-left p-4 rounded-2xl glass hover:glass-hover border border-white/5 transition-all text-sm text-slate-300">{s}</button>)}
                     </div>
                  </div>
                ) : (
                  activeChat.messages.map((msg) => (
                    <div key={msg.id} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                      <div className={`max-w-[85%] md:max-w-[75%] rounded-3xl px-6 py-4 shadow-xl ${msg.role === 'user' ? 'bg-primary text-white rounded-tr-none' : 'glass border border-white/5 text-slate-200 rounded-tl-none'}`}>
                        <div className="markdown-body text-[15px] leading-relaxed"><Markdown>{msg.text}</Markdown></div>
                      </div>
                      <div className="mt-2 flex items-center gap-3 px-2 text-[9px] font-black uppercase tracking-widest text-slate-500">
                         {msg.role === 'model' && (
                           <button onClick={() => handleSpeakMessage(msg)} className={`flex items-center gap-1 hover:text-primary transition-colors ${speakingMessageId === msg.id ? 'text-primary' : ''}`}>
                             <Volume2 size={12} /> {speakingMessageId === msg.id ? 'Speaking...' : 'Listen'}
                           </button>
                         )}
                         <span>{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                    </div>
                  ))
                )}
                {isTyping && <div className="flex justify-start"><div className="glass px-5 py-3 rounded-2xl rounded-tl-none border border-white/5 flex items-center gap-3"><div className="flex gap-1"><div className="size-1.5 bg-primary rounded-full animate-bounce" /><div className="size-1.5 bg-primary rounded-full animate-bounce delay-100" /><div className="size-1.5 bg-primary rounded-full animate-bounce delay-200" /></div><span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Processing</span></div></div>}
              </div>

              <footer className="p-4 md:p-8 bg-[#050505]/80 backdrop-blur-xl border-t border-white/5">
                <div className="max-w-4xl mx-auto flex items-end gap-3 glass p-2 rounded-[2rem] border border-white/10 focus-within:border-primary/50 transition-all shadow-2xl">
                  <button onClick={() => setIsListening(!isListening)} className={`p-3 rounded-full transition-all ${isListening ? 'bg-red-500 text-white animate-pulse' : 'text-slate-400 hover:text-white'}`}><Mic size={20} /></button>
                  <textarea value={inputText} onChange={e => setInputText(e.target.value)} onKeyDown={e => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), handleSendMessage())} placeholder="Message DEEPTHINK..." className="flex-1 bg-transparent border-none focus:ring-0 text-sm py-3 px-2 min-h-[44px] max-h-40 resize-none no-scrollbar" />
                  <button onClick={() => handleSendMessage()} disabled={isTyping || (!inputText.trim() && attachments.length === 0)} className="p-3 bg-primary text-white rounded-full shadow-lg shadow-primary/20 hover:scale-105 active:scale-95 disabled:opacity-50 disabled:scale-100 transition-all"><Send size={20} /></button>
                </div>
              </footer>
            </motion.div>
          ) : (
            <TabContent activeTab={activeTab} setActiveTab={setActiveTab} chats={chats} logout={logout} user={user} isBrowserOnline={isBrowserOnline} />
          )}
        </AnimatePresence>

        {/* Mobile Nav */}
        <nav className="md:hidden flex items-center justify-around border-t border-white/5 bg-[#050505]/80 backdrop-blur-xl px-4 py-4 shrink-0">
          <MobileNavButton active={activeTab === 'chats'} onClick={() => {setActiveTab('chats'); setSelectedChatId(null)}} icon={<MessageSquare size={20} />} label="Chats" />
          <MobileNavButton active={activeTab === 'library'} onClick={() => {setActiveTab('library'); setSelectedChatId(null)}} icon={<Folder size={20} />} label="Vault" />
          <div className="pb-8"><button onClick={handleNewSession} className="bg-primary size-14 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-primary/20 -mt-8"><Plus size={28} /></button></div>
          <MobileNavButton active={activeTab === 'extensions'} onClick={() => {setActiveTab('extensions'); setSelectedChatId(null)}} icon={<Blocks size={20} />} label="Store" />
          <MobileNavButton active={activeTab === 'settings'} onClick={() => {setActiveTab('settings'); setSelectedChatId(null)}} icon={<Settings size={20} />} label="Setup" />
        </nav>
      </main>

      {/* Delete Confirmation */}
      <AnimatePresence>
        {chatToDelete && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
             <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-slate-900 border border-white/10 rounded-3xl p-8 w-full max-w-sm shadow-2xl space-y-6">
                <div className="space-y-2 text-center">
                   <h3 className="text-xl font-bold">Wipe Session?</h3>
                   <p className="text-slate-400 text-sm">This will permanently delete all logs from this neural workspace. This action is irreversible.</p>
                </div>
                <div className="flex gap-3">
                   <button onClick={() => setChatToDelete(null)} className="flex-1 py-3 bg-white/5 rounded-xl font-bold hover:bg-white/10 transition-all">Cancel</button>
                   <button onClick={async () => {
                     if (isLocalGuest) setChats(prev => prev.filter(c => c.id !== chatToDelete));
                     else await deleteDoc(doc(db, 'chats', chatToDelete!));
                     if (selectedChatId === chatToDelete) setSelectedChatId(null);
                     setChatToDelete(null);
                   }} className="flex-1 py-3 bg-red-500 text-white rounded-xl font-bold shadow-lg shadow-red-500/20 hover:bg-red-600 transition-all">Delete</button>
                </div>
             </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// --- Internal Components ---

function SidebarNavLink({ active, onClick, icon, label }: { active: boolean, onClick: () => void, icon: ReactNode, label: string }) {
  return (
    <button onClick={onClick} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all font-bold text-sm ${active ? 'bg-primary/10 text-primary border border-primary/20' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}>
      {icon} <span>{label}</span>
    </button>
  );
}

function SidebarFolderLink({ active, onClick, label, count }: { active: boolean, onClick: () => void, label: string, count: number }) {
  return (
    <button onClick={onClick} className={`w-full flex items-center justify-between px-3 py-2 rounded-xl transition-all text-xs font-bold ${active ? 'bg-white/10 text-white' : 'text-slate-500 hover:text-white hover:bg-white/5'}`}>
      <div className="flex items-center gap-2"><Folder size={14} className={active ? 'text-primary' : ''} /> {label}</div>
      <span className="opacity-40 text-[10px] tabular-nums font-black">{count}</span>
    </button>
  );
}

function MobileNavButton({ active, onClick, icon, label }: { active: boolean, onClick: () => void, icon: ReactNode, label: string }) {
  return (
    <button onClick={onClick} className={`flex flex-col items-center gap-1 transition-all ${active ? 'text-primary' : 'text-slate-500 hover:text-white'}`}>
      {icon} <span className="text-[10px] font-black uppercase tracking-tighter">{label}</span>
    </button>
  );
}

function TabContent({ activeTab, setActiveTab, chats, logout, user, isBrowserOnline }: any) {
  return (
    <div className="flex flex-col h-full overflow-y-auto no-scrollbar">
      {activeTab === 'chats' && (
        <div className="p-6 md:p-10 space-y-8">
           <header className="space-y-1">
              <h2 className="text-3xl font-black italic tracking-tighter text-glow">Neural Workspace</h2>
              <p className="text-slate-500 text-sm font-bold uppercase tracking-widest">Active Conversations ({chats.length})</p>
           </header>
           <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {chats.map((chat: ChatItem) => (
                <button key={chat.id} onClick={() => setActiveTab('chats') || (window as any).dispatchEvent(new CustomEvent('selectChat', { detail: chat.id }))} className="group relative flex flex-col bg-slate-900/40 border border-white/5 rounded-3xl p-5 hover:glass-hover transition-all text-left">
                  <div className="flex justify-between items-start mb-4">
                    <div className="p-2 rounded-xl bg-primary/10 text-primary border border-primary/20"><MessageSquare size={20} /></div>
                    <span className="text-[9px] font-black text-slate-600 uppercase tracking-widest tabular-nums">{chat.time}</span>
                  </div>
                  <h3 className="font-bold text-sm mb-2 group-hover:text-primary transition-colors line-clamp-2">{chat.title || 'Untitled Session'}</h3>
                  <div className="mt-auto pt-4 border-t border-white/5 flex items-center justify-between">
                     <span className="text-[8px] font-black uppercase tracking-widest text-slate-500">{chat.engine}</span>
                     <ChevronRight size={14} className="text-slate-600 group-hover:text-white transition-all transform group-hover:translate-x-1" />
                  </div>
                </button>
              ))}
           </div>
        </div>
      )}

      {activeTab === 'library' && (
        <div className="flex flex-col items-center justify-center p-10 h-full text-center space-y-4">
           <div className="size-20 rounded-full bg-slate-900 flex items-center justify-center text-slate-700 border border-white/5"><Folder size={40} /></div>
           <h2 className="text-xl font-bold italic tracking-tighter">Secure Vault</h2>
           <p className="text-slate-500 text-sm max-w-sm">Synchronized documents and neural assets will appear in this decentralized encrypted storage.</p>
        </div>
      )}

      {activeTab === 'extensions' && (
        <div className="p-6 md:p-10 space-y-8">
           <header className="space-y-1">
              <h2 className="text-3xl font-black italic tracking-tighter text-glow">Marketplace</h2>
              <p className="text-slate-500 text-sm font-bold uppercase tracking-widest">Enhance Intelligence Core</p>
           </header>
           <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {EXTENSIONS_LIST.map(ext => (
                <div key={ext.id} className="bg-slate-900/40 border border-white/5 rounded-3xl p-6 flex gap-5 hover:border-primary/30 transition-all group">
                   <div className="size-14 rounded-2xl bg-slate-800 flex items-center justify-center border border-white/10 text-slate-400 group-hover:text-primary transition-colors">{ext.icon}</div>
                   <div className="flex-1">
                      <div className="flex justify-between items-start mb-1">
                         <h3 className="font-bold text-sm">{ext.name}</h3>
                         <span className="text-[8px] font-black uppercase bg-slate-800 px-2 py-0.5 rounded text-slate-500">Free</span>
                      </div>
                      <p className="text-[10px] text-slate-500 font-bold uppercase mb-2">by {ext.author}</p>
                      <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">{ext.desc}</p>
                   </div>
                </div>
              ))}
           </div>
        </div>
      )}

      {activeTab === 'settings' && (
        <div className="p-6 md:p-10 max-w-2xl mx-auto w-full space-y-10">
           <header className="space-y-1">
              <h2 className="text-3xl font-black italic tracking-tighter text-glow">Setup & Config</h2>
              <p className="text-slate-500 text-sm font-bold uppercase tracking-widest">Manage your neural identity</p>
           </header>
           
           <section className="space-y-4">
              <div className="bg-slate-900/40 border border-white/5 rounded-3xl p-6 flex items-center gap-6">
                 <div className="size-20 rounded-full bg-slate-800 border-2 border-primary/20 p-1">
                    <div className="w-full h-full rounded-full overflow-hidden bg-slate-700 flex items-center justify-center">
                       <OptimizedImage src={user.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.uid}`} alt="User" width={80} height={80} />
                    </div>
                 </div>
                 <div className="flex-1">
                    <h3 className="font-bold text-lg">{user.displayName || 'DeepThink Explorer'}</h3>
                    <p className="text-xs text-slate-500 mb-4">{user.email}</p>
                    <div className="flex gap-2">
                       <button className="px-4 py-1.5 bg-white/5 rounded-full text-[10px] font-black uppercase hover:bg-white/10 transition-all">Edit Identity</button>
                    </div>
                 </div>
              </div>
           </section>

           <section className="space-y-4">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">Connectivity Status</p>
              <div className="bg-slate-900/40 border border-white/5 rounded-3xl p-6 space-y-4">
                 <StatusRow label="Cloud Link" status={isBrowserOnline ? 'Synced' : 'Offline'} active={isBrowserOnline} />
                 <StatusRow label="Cerebras Core" status="Operational" active={true} />
                 <StatusRow label="Local Host" status="Ready" active={true} />
              </div>
           </section>

           <button onClick={logout} className="w-full py-4 bg-red-500/10 border border-red-500/20 text-red-500 font-black text-xs uppercase tracking-widest rounded-2xl hover:bg-red-500 hover:text-white transition-all">Terminate session</button>
        </div>
      )}
    </div>
  );
}

function StatusRow({ label, status, active }: { label: string, status: string, active: boolean }) {
  return (
    <div className="flex items-center justify-between">
       <span className="text-sm font-bold text-slate-400">{label}</span>
       <div className="flex items-center gap-2">
          <div className={`size-1.5 rounded-full ${active ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`} />
          <span className={`text-[10px] font-black uppercase tracking-widest ${active ? 'text-emerald-500' : 'text-red-500'}`}>{status}</span>
       </div>
    </div>
  );
}
