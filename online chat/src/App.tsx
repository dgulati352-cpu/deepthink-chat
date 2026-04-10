import React, { Component, ErrorInfo, ReactNode, useState, useRef, useEffect } from 'react';
import { 
  Camera, 
  Edit3, 
  Search, 
  ArrowLeft, 
  Phone, 
  Video, 
  Paperclip, 
  CheckCheck, 
  Plus, 
  Image as ImageIcon, 
  Smile, 
  Send, 
  Mic, 
  Monitor, 
  MessageSquare, 
  Users, 
  Settings as SettingsIcon,
  PhoneOff,
  Grid,
  ChevronRight,
  Mail,
  X,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  User,
  Session,
  AuthError
} from '@supabase/supabase-js';
import { supabase, auth, db, serverTimestamp, handleSupabaseError } from './supabase';

// --- Types ---

type Screen = 'login' | 'verify' | 'chats' | 'chat-detail' | 'video-call' | 'incoming-call';

interface Call {
  id: string;
  caller_id: string;
  receiver_id: string;
  status: 'ringing' | 'active' | 'ended' | 'rejected';
  type: 'video' | 'audio';
  timestamp: string;
  callerName?: string;
  callerAvatar?: string;
}

interface Chat {
  id: string;
  name: string;
  avatar: string;
  lastMessage: string;
  time: string;
  unreadCount?: number;
  online?: boolean;
  isGroup?: boolean;
  groupAvatars?: string[];
  lastSender?: string;
  status?: 'sent' | 'delivered' | 'read';
  participants: string[];
}

interface Message {
  id: string;
  text?: string;
  image?: string;
  time: string;
  isMe: boolean;
  status?: 'sent' | 'delivered' | 'read';
  senderId: string;
  timestamp: string;
}

interface UserProfile {
  uid: string;
  displayName: string;
  photoURL: string;
  phoneNumber: string;
  status: string;
}

// --- Error Boundary ---

interface EBProps {
  children: ReactNode;
}

interface EBState {
  hasError: boolean;
  error: Error | null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
class ErrorBoundary extends React.Component<EBProps, EBState> {
  constructor(props: EBProps) {
    super(props);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.state = {
      hasError: false,
      error: null as any
    };
  }

  static getDerivedStateFromError(error: Error): EBState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught error:", error, errorInfo);
  }

  render() {
    const { hasError, error } = this.state;
    if (hasError) {
      let errorMessage = "Something went wrong.";
      try {
        const parsedError = JSON.parse(error?.message || "");
        if (parsedError.error) {
          errorMessage = `Supabase Error: ${parsedError.error} during ${parsedError.operation} on ${parsedError.path}`;
        }
      } catch (e) {
        errorMessage = error?.message || errorMessage;
      }

      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
          <div className="bg-white p-8 rounded-3xl shadow-xl max-w-md w-full text-center">
            <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <AlertCircle size={32} />
            </div>
            <h2 className="text-2xl font-bold text-slate-800 mb-2">Oops!</h2>
            <p className="text-slate-600 mb-6">{errorMessage}</p>
            <button 
              onClick={() => window.location.reload()}
              className="w-full py-3 bg-primary text-white rounded-2xl font-bold shadow-lg shadow-primary/30 hover:scale-[1.02] active:scale-[0.98] transition-all"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

// --- Components ---

const Layout = ({ children }: { children: React.ReactNode }) => (
  <div className="flex justify-center min-h-screen bg-slate-100">
    <div className="w-full max-w-md bg-white shadow-2xl relative flex flex-col overflow-hidden h-screen">
      {children}
    </div>
  </div>
);

const LoginScreen = ({ onContinue, onGuestContinue }: { onContinue: (phone: string) => void, onGuestContinue: () => void, key?: string }) => {
  const [phone, setPhone] = useState('');
  const [countryCode, setCountryCode] = useState('+1');
  const [loading, setLoading] = useState(false);

  const handleContinue = () => {
    // Sanitize: remove all non-numeric characters except the leading +
    const sanitizedPhone = `${countryCode}${phone.replace(/\D/g, '')}`;
    onContinue(sanitizedPhone);
  };

  return (
    <motion.div 
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="flex flex-col h-full p-6"
    >
      <div className="flex items-center mb-10">
        <button className="p-2 -ml-2 rounded-full hover:bg-slate-100">
          <ArrowLeft size={24} />
        </button>
        <h2 className="ml-4 text-lg font-bold">Login</h2>
      </div>

      <div className="mb-8">
        <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center mb-6">
          <MessageSquare className="text-primary" size={32} />
        </div>
        <h1 className="text-3xl font-bold mb-3">Enter your phone number</h1>
        <p className="text-slate-500">
          We'll send you a 6-digit verification code to confirm your identity and secure your account.
        </p>
      </div>

      <div className="space-y-6">
        <div className="flex gap-4">
          <div className="w-1/3">
            <label className="block text-sm font-semibold mb-2">Country Code</label>
            <div className="relative">
              <select 
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
                className="w-full h-14 bg-white border border-primary/20 rounded-xl px-4 appearance-none focus:ring-2 focus:ring-primary/50 outline-none"
              >
                <option value="+1">🇺🇸 +1</option>
                <option value="+44">🇬🇧 +44</option>
                <option value="+91">🇮🇳 +91</option>
              </select>
              <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                <ChevronRight size={20} className="rotate-90" />
              </div>
            </div>
          </div>
          <div className="flex-1">
            <label className="block text-sm font-semibold mb-2">Phone number</label>
            <input 
              type="tel" 
              placeholder="000 000 0000"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full h-14 bg-white border border-primary/20 rounded-xl px-4 focus:ring-2 focus:ring-primary/50 outline-none"
            />
          </div>
        </div>

        <p className="text-xs text-slate-400 text-center">
          By continuing, you agree to our <span className="text-primary font-medium">Terms of Service</span> and <span className="text-primary font-medium">Privacy Policy</span>.
        </p>

        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
          <p className="text-xs text-slate-500 leading-relaxed">
            <span className="font-bold text-slate-700">Troubleshooting:</span> If SMS fails, ensure 
            <span className="font-medium text-primary"> Phone Auth</span> is enabled and your 
            <span className="font-medium text-primary"> SMS Region</span> is allowed in the Supabase Console. 
          </p>
        </div>

        <button 
          onClick={handleContinue}
          disabled={!phone || loading}
          className="w-full h-14 bg-primary text-white font-bold rounded-xl flex items-center justify-center gap-2 hover:opacity-90 transition-all active:scale-[0.98] disabled:opacity-50"
        >
          {loading ? 'Sending...' : 'Continue'} <Send size={18} />
        </button>
      </div>

      <div className="flex items-center gap-4 py-4">
        <div className="h-px bg-slate-200 flex-1"></div>
        <span className="text-slate-400 text-sm">or</span>
        <div className="h-px bg-slate-200 flex-1"></div>
      </div>

      <button className="w-full h-14 border border-slate-200 rounded-xl flex items-center justify-center gap-3 font-semibold hover:bg-slate-50 transition-colors">
        <Mail size={20} /> Continue with Email
      </button>

      <button
        onClick={onGuestContinue}
        className="w-full h-14 border border-primary/30 bg-primary/5 text-primary rounded-xl flex items-center justify-center gap-3 font-semibold hover:bg-primary/10 transition-colors"
      >
        <Users size={20} /> Continue as Guest
      </button>
    </motion.div>
  );
};

const VerifyScreen = ({ onVerify, onBack, phoneNumber }: { onVerify: (otp: string) => Promise<void>, onBack: () => void, phoneNumber: string, key?: string }) => {
  const [code, setCode] = useState(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);

  const handleChange = (index: number, value: string) => {
    if (value.length > 1) value = value.slice(-1);
    const newCode = [...code];
    newCode[index] = value;
    setCode(newCode);
    setError(null);

    // Move to next input
    if (value && index < 5) {
      inputs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !code[index] && index > 0) {
      inputs.current[index - 1]?.focus();
    }
  };

  const handleVerify = async () => {
    setLoading(true);
    setError(null);
    try {
      await onVerify(code.join(''));
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Invalid code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="flex flex-col h-full p-6"
    >
      <div className="flex items-center mb-10">
        <button onClick={onBack} className="p-2 -ml-2 rounded-full hover:bg-slate-100">
          <ArrowLeft size={24} />
        </button>
        <h2 className="ml-4 text-lg font-bold">Verification</h2>
      </div>

      <div className="mb-8">
        <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center mb-6">
          <div className="relative">
            <Phone className="text-primary" size={32} />
            <div className="absolute -top-1 -right-1 bg-primary text-white rounded-full p-0.5">
              <CheckCheck size={10} />
            </div>
          </div>
        </div>
        <h1 className="text-3xl font-bold mb-3">Verify your number</h1>
        <p className="text-slate-500 mb-2">
          Enter the 6-digit code we sent to your phone number <span className="font-semibold text-slate-900">{phoneNumber}</span>.
        </p>
      </div>

      <div className="flex justify-between gap-2 mb-6">
        {code.map((digit, i) => (
          <input 
            key={i}
            ref={(el) => { inputs.current[i] = el; }}
            type="text" 
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={1}
            value={digit}
            onChange={(e) => handleChange(i, e.target.value)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            className="w-full h-14 text-center text-xl font-bold bg-white border-b-2 border-slate-200 focus:border-primary focus:ring-0 outline-none transition-all"
          />
        ))}
      </div>

      {error && (
        <div className="mb-6 p-3 bg-red-50 border border-red-100 rounded-xl">
          <p className="text-xs text-red-600 font-medium">{error}</p>
        </div>
      )}

      <div className="mt-auto space-y-6">
        <button 
          onClick={handleVerify}
          disabled={code.some(d => !d) || loading}
          className="w-full h-14 bg-primary text-white font-bold rounded-xl shadow-lg shadow-primary/25 hover:opacity-90 transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? 'Verifying...' : 'Verify'}
        </button>
        <div className="text-center">
          <p className="text-slate-400 text-sm mb-1">Didn't receive a code?</p>
          <button className="text-primary font-semibold text-sm hover:underline">
            Resend code
          </button>
        </div>
      </div>
    </motion.div>
  );
};

const ChatListScreen = ({ 
  chats, 
  onChatSelect, 
  onLogout,
  onNewChat,
  currentUserProfile
}: { 
  chats: Chat[], 
  onChatSelect: (chat: Chat) => void, 
  onLogout: () => void,
  onNewChat: () => void,
  currentUserProfile: UserProfile | null,
  key?: string
}) => (
  <motion.div 
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    className="flex flex-col h-full"
  >
    <header className="px-4 pt-6 pb-4 glass sticky top-0 z-10">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-primary/20 border-2 border-primary/30 overflow-hidden">
            <img src={currentUserProfile?.photoURL || "https://picsum.photos/seed/me/100"} alt="Me" className="w-full h-full object-cover" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Messages</h1>
        </div>
        <div className="flex gap-2">
          <button className="p-2 rounded-full hover:bg-primary/10 text-primary transition-colors">
            <Camera size={20} />
          </button>
          <button className="p-2 rounded-full hover:bg-primary/10 text-primary transition-colors">
            <Edit3 size={20} />
          </button>
        </div>
      </div>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-primary/60" size={18} />
        <input 
          type="text" 
          placeholder="Search conversations..."
          className="w-full bg-primary/5 border-none rounded-xl py-2.5 pl-10 pr-4 focus:ring-2 focus:ring-primary/20 text-sm outline-none"
        />
      </div>
    </header>

    <main className="flex-1 overflow-y-auto px-4 py-2">
      <p className="text-[10px] font-bold uppercase tracking-widest text-primary/60 mb-4">Recent Chats</p>
      <div className="space-y-1">
        {chats.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mb-4">
              <MessageSquare className="text-slate-300" size={32} />
            </div>
            <p className="text-slate-500 font-medium">No messages yet</p>
            <p className="text-slate-400 text-sm">Start a conversation with someone!</p>
          </div>
        ) : (
          chats.map((chat) => (
            <div 
              key={chat.id}
              onClick={() => onChatSelect(chat)}
              className="group flex items-center gap-4 py-3 cursor-pointer hover:bg-primary/5 px-2 -mx-2 rounded-xl transition-all"
            >
              <div className="relative shrink-0">
                {chat.isGroup ? (
                  <div className="relative w-14 h-14">
                    <div className="absolute top-0 right-0 w-10 h-10 rounded-full border-2 border-white overflow-hidden">
                      <img src={chat.groupAvatars?.[0]} alt="Group" className="w-full h-full object-cover" />
                    </div>
                    <div className="absolute bottom-0 left-0 w-10 h-10 rounded-full border-2 border-white overflow-hidden">
                      <img src={chat.groupAvatars?.[1]} alt="Group" className="w-full h-full object-cover" />
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="w-14 h-14 rounded-full overflow-hidden ring-2 ring-transparent group-hover:ring-primary/30 transition-all">
                      <img src={chat.avatar} alt={chat.name} className="w-full h-full object-cover" />
                    </div>
                    {chat.online && (
                      <div className="absolute bottom-0 right-0 w-4 h-4 bg-green-500 border-2 border-white rounded-full"></div>
                    )}
                  </>
                )}
              </div>
              <div className="flex-1 min-w-0 border-b border-primary/5 pb-3">
                <div className="flex justify-between items-baseline mb-1">
                  <h3 className="font-semibold text-base truncate">{chat.name}</h3>
                  <span className="text-xs text-slate-400 font-medium">{chat.time}</span>
                </div>
                <div className="flex justify-between items-center">
                  <p className={`text-sm truncate pr-4 ${chat.unreadCount ? 'text-slate-900 font-medium' : 'text-slate-500'}`}>
                    {chat.lastSender && <span className="text-primary font-bold mr-1">{chat.lastSender}:</span>}
                    {chat.lastMessage}
                  </p>
                  {chat.unreadCount ? (
                    <span className="bg-primary text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center">
                      {chat.unreadCount}
                    </span>
                  ) : chat.status === 'read' ? (
                    <CheckCheck size={14} className="text-primary" />
                  ) : chat.status === 'delivered' ? (
                    <Paperclip size={14} className="text-slate-400" />
                  ) : null}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </main>

    <button 
      onClick={onNewChat}
      className="absolute bottom-24 right-6 w-14 h-14 bg-primary text-white rounded-full shadow-lg shadow-primary/40 flex items-center justify-center hover:scale-105 transition-transform active:scale-95"
    >
      <Plus size={24} />
    </button>

    <nav className="bg-white border-t border-primary/10 px-6 py-3">
      <div className="flex justify-between items-center">
        <button className="flex flex-col items-center gap-1 text-primary">
          <MessageSquare size={22} />
          <span className="text-[10px] font-bold uppercase tracking-wider">Chats</span>
        </button>
        <button className="flex flex-col items-center gap-1 text-slate-400 hover:text-primary transition-colors">
          <Phone size={22} />
          <span className="text-[10px] font-bold uppercase tracking-wider">Calls</span>
        </button>
        <button className="flex flex-col items-center gap-1 text-slate-400 hover:text-primary transition-colors">
          <Users size={22} />
          <span className="text-[10px] font-bold uppercase tracking-wider">Contacts</span>
        </button>
        <button 
          onClick={onLogout}
          className="flex flex-col items-center gap-1 text-slate-400 hover:text-red-500 transition-colors"
        >
          <SettingsIcon size={22} />
          <span className="text-[10px] font-bold uppercase tracking-wider">Logout</span>
        </button>
      </div>
    </nav>
  </motion.div>
);

const ChatDetailScreen = ({ 
  chat, 
  onBack, 
  onVideoCall,
  currentUser
}: { 
  chat: Chat, 
  onBack: () => void, 
  onVideoCall: () => void,
  currentUser: User | null,
  key?: string
}) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const [subscription, setSubscription] = useState<any>(null);

  useEffect(() => {
    if (!chat.id) return;

    // Load initial messages
    const loadMessages = async () => {
      try {
        const { data, error } = await db.messages.getByChat(chat.id);
        if (error) throw error;
        
        const msgs = (data || []).map((doc: any) => {
          const timestamp = doc.timestamp ? new Date(doc.timestamp) : new Date();
          return {
            id: doc.id,
            ...doc,
            isMe: doc.sender_id === currentUser?.id,
            time: timestamp ? new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: 'numeric' }).format(timestamp) : '...'
          } as Message;
        });
        setMessages(msgs);
        
        setTimeout(() => {
          scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
        }, 100);
      } catch (error) {
        handleSupabaseError(error, 'LIST', `chats/${chat.id}/messages`);
      }
    };

    loadMessages();

    // Subscribe to new messages
    const sub = db.messages.subscribe(chat.id, (payload) => {
      const newMsg = payload.new;
      if (newMsg) {
        const timestamp = newMsg.timestamp ? new Date(newMsg.timestamp) : new Date();
        const msg: Message = {
          id: newMsg.id,
          ...newMsg,
          isMe: newMsg.sender_id === currentUser?.id,
          time: timestamp ? new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: 'numeric' }).format(timestamp) : '...'
        };
        setMessages(prev => [...prev, msg]);
        
        setTimeout(() => {
          scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
        }, 100);
      }
    });

    setSubscription(sub);

    return () => {
      if (subscription) {
        supabase.removeChannel(subscription);
      }
    };
  }, [chat.id, currentUser]);

  const handleSendMessage = async () => {
    if (!newMessage.trim() || !currentUser) return;
    const text = newMessage;
    setNewMessage('');

    try {
      await db.messages.create({
        chat_id: chat.id,
        sender_id: currentUser.id,
        text,
        timestamp: serverTimestamp(),
        status: 'sent'
      });
    } catch (error) {
      handleSupabaseError(error, 'CREATE', `chats/${chat.id}/messages`);
    }

    try {
      await db.chats.update(chat.id, {
        last_message: text,
        last_message_time: serverTimestamp()
      });
    } catch (error) {
      handleSupabaseError(error, 'UPDATE', `chats/${chat.id}`);
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      className="flex flex-col h-full bg-background-light"
    >
      <header className="px-4 py-3 glass flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="p-2 -ml-2 rounded-full hover:bg-slate-100">
            <ArrowLeft size={24} />
          </button>
          <div className="relative">
            <div className="w-10 h-10 rounded-full border-2 border-primary/20 overflow-hidden">
              <img src={chat.avatar} alt={chat.name} className="w-full h-full object-cover" />
            </div>
            {chat.online && (
              <div className="absolute bottom-0 right-0 w-3 h-3 bg-green-500 border-2 border-white rounded-full"></div>
            )}
          </div>
          <div>
            <h2 className="text-base font-bold leading-tight">{chat.name}</h2>
            <p className="text-primary text-xs font-medium">{chat.online ? 'Online' : 'Offline'}</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button className="p-2 rounded-full hover:bg-primary/10 text-primary transition-colors">
            <Phone size={20} />
          </button>
          <button onClick={onVideoCall} className="p-2 rounded-full hover:bg-primary/10 text-primary transition-colors">
            <Video size={20} />
          </button>
        </div>
      </header>

      <main ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-6">
        <div className="flex justify-center">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 bg-slate-200/50 px-3 py-1 rounded-full">Today</span>
        </div>

        {messages.map((msg) => (
          <div 
            key={msg.id}
            className={`flex items-end gap-3 max-w-[85%] ${msg.isMe ? 'ml-auto justify-end' : ''}`}
          >
            {!msg.isMe && (
              <div className="w-8 h-8 rounded-full overflow-hidden shrink-0 mb-1 border border-primary/10">
                <img src={chat.avatar} alt={chat.name} className="w-full h-full object-cover" />
              </div>
            )}
            <div className={`flex flex-col gap-1 ${msg.isMe ? 'items-end' : 'items-start'}`}>
              {msg.text && (
                <div className={msg.isMe ? 'chat-bubble-outgoing px-4 py-3' : 'chat-bubble-incoming px-4 py-3'}>
                  <p className="text-sm leading-relaxed">{msg.text}</p>
                </div>
              )}
              {msg.image && (
                <div className="relative group cursor-pointer overflow-hidden rounded-xl border-4 border-white shadow-md">
                  <img src={msg.image} alt="Sent" className="aspect-video object-cover w-full hover:scale-105 transition-transform duration-500" />
                </div>
              )}
              <div className="flex items-center gap-1 mt-1">
                <p className="text-slate-400 text-[10px] font-medium">{msg.time}</p>
                {msg.isMe && (
                  <CheckCheck size={12} className={msg.status === 'read' ? 'text-primary' : 'text-slate-300'} />
                )}
              </div>
            </div>
          </div>
        ))}
      </main>

      <footer className="p-4 bg-white border-t border-primary/10">
        <div className="flex items-center gap-3">
          <button className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0 hover:bg-primary/20 transition-colors">
            <Plus size={20} />
          </button>
          <div className="flex-1 flex items-center bg-slate-100 rounded-full px-4 h-12 gap-2 border border-transparent focus-within:border-primary/30 transition-all">
            <input 
              type="text" 
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
              placeholder="Type a message..."
              className="flex-1 bg-transparent border-none focus:ring-0 text-sm py-2 outline-none"
            />
            <div className="flex items-center gap-2 text-slate-400">
              <button className="hover:text-primary transition-colors"><ImageIcon size={20} /></button>
              <button className="hover:text-primary transition-colors"><Smile size={20} /></button>
            </div>
          </div>
          <button 
            onClick={handleSendMessage}
            className="w-12 h-12 rounded-full bg-primary text-white shadow-lg shadow-primary/30 flex items-center justify-center hover:scale-105 active:scale-95 transition-all shrink-0"
          >
            <Send size={20} />
          </button>
        </div>
        <div className="mt-4 flex justify-center">
          <div className="w-32 h-1.5 bg-slate-200 rounded-full"></div>
        </div>
      </footer>
    </motion.div>
  );
};

const IncomingCallScreen = ({ call, onAccept, onReject }: { call: Call, onAccept: () => void, onReject: () => void }) => (
  <motion.div 
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    exit={{ opacity: 0 }}
    className="absolute inset-0 z-[100] bg-slate-900 flex flex-col items-center justify-center p-8 text-white"
  >
    <div className="absolute inset-0 z-0">
      <img src={call.callerAvatar} alt={call.callerName} className="w-full h-full object-cover opacity-30 blur-xl" />
      <div className="absolute inset-0 bg-gradient-to-b from-slate-900/40 via-slate-900/80 to-slate-900"></div>
    </div>

    <div className="relative z-10 flex flex-col items-center text-center">
      <motion.div 
        animate={{ scale: [1, 1.1, 1] }}
        transition={{ repeat: Infinity, duration: 2 }}
        className="w-32 h-32 rounded-full border-4 border-primary/50 p-1 mb-8"
      >
        <img src={call.callerAvatar} alt={call.callerName} className="w-full h-full rounded-full object-cover" />
      </motion.div>
      
      <h2 className="text-3xl font-bold mb-2">{call.callerName}</h2>
      <p className="text-primary font-medium animate-pulse">Incoming Video Call...</p>
    </div>

    <div className="relative z-10 mt-auto w-full flex justify-around items-center pb-12">
      <button 
        onClick={onReject}
        className="w-16 h-16 rounded-full bg-red-500 flex items-center justify-center shadow-lg shadow-red-500/40 hover:scale-110 transition-transform"
      >
        <PhoneOff size={28} />
      </button>
      <button 
        onClick={onAccept}
        className="w-16 h-16 rounded-full bg-green-500 flex items-center justify-center shadow-lg shadow-green-500/40 hover:scale-110 transition-transform"
      >
        <Video size={28} />
      </button>
    </div>
  </motion.div>
);

const VideoCallScreen = ({ call, onEndCall, currentUserProfile }: { call: Call, onEndCall: () => void, currentUserProfile: UserProfile | null }) => (
  <motion.div 
    initial={{ opacity: 0, scale: 1.1 }}
    animate={{ opacity: 1, scale: 1 }}
    exit={{ opacity: 0, scale: 0.9 }}
    className="absolute inset-0 z-50 bg-slate-900 flex flex-col"
  >
    <div className="absolute inset-0 z-0">
      <img src={call.callerAvatar} alt={call.callerName} className="w-full h-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/60"></div>
    </div>

    <div className="relative z-10 flex flex-col h-full p-8">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3 bg-black/20 backdrop-blur-md px-4 py-2 rounded-full border border-white/10">
          <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></div>
          <span className="text-white text-sm font-medium">00:00:15</span>
          <div className="w-px h-4 bg-white/20 mx-2"></div>
          <span className="text-white text-sm">Call with {call.callerName}</span>
        </div>
      </div>
      <div className="mt-8 self-end w-32 aspect-[3/4] rounded-xl overflow-hidden border-2 border-primary/50 shadow-2xl relative">
        <img src={currentUserProfile?.photoURL} alt="Me" className="w-full h-full object-cover" />
        <div className="absolute bottom-2 left-2 px-2 py-0.5 bg-black/40 backdrop-blur-sm rounded text-[10px] text-white">
          You ({currentUserProfile?.displayName})
        </div>
      </div>

      <div className="mt-auto flex flex-col items-center gap-8">
        <div className="bg-black/40 backdrop-blur-xl border border-white/10 p-4 rounded-2xl flex items-center gap-6">
          <button className="flex flex-col items-center gap-1">
            <div className="w-12 h-12 flex items-center justify-center rounded-full bg-white/10 border border-white/5 text-white hover:bg-white/20 transition-all">
              <Mic size={20} />
            </div>
            <span className="text-[10px] text-white/70 uppercase tracking-widest font-semibold">Mute</span>
          </button>
          <button 
            onClick={onEndCall}
            className="w-14 h-14 flex items-center justify-center rounded-full bg-red-500 text-white shadow-lg shadow-red-500/40 hover:scale-110 transition-transform"
          >
            <PhoneOff size={24} />
          </button>
          <button className="flex flex-col items-center gap-1">
            <div className="w-12 h-12 flex items-center justify-center rounded-full bg-white/10 border border-white/5 text-white hover:bg-white/20 transition-all">
              <Video size={20} />
            </div>
            <span className="text-[10px] text-white/70 uppercase tracking-widest font-semibold">Camera</span>
          </button>
        </div>
      </div>
    </div>
  </motion.div>
);

// --- Main App ---

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}

function AppContent() {
  const LOCAL_GUEST_ID = 'guest-local-online-chat';
  const [screen, setScreen] = useState<Screen>('login');
  const [selectedChat, setSelectedChat] = useState<Chat | null>(null);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otpHash, setOtpHash] = useState('');
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [chats, setChats] = useState<Chat[]>([]);
  const [isNewChatModalOpen, setIsNewChatModalOpen] = useState(false);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [activeCall, setActiveCall] = useState<Call | null>(null);
  const [chatSubscriptions, setChatSubscriptions] = useState<any[]>([]);
  const [isGuestMode, setIsGuestMode] = useState(false);

  // Test Supabase connection
  useEffect(() => {
    const testConnection = async () => {
      try {
        const { error } = await supabase.from('users').select('uid').limit(1);
        if (error && error.message.includes('relation') && error.message.includes('does not exist')) {
          console.error("Please create the database tables. See SUPABASE_SETUP.md for SQL commands.");
        }
      } catch (error) {
        console.error("Please check your Supabase configuration.");
      }
    };
    testConnection();
  }, []);

  // Listen for auth changes
  useEffect(() => {
    const { data: { subscription } } = auth.onAuthStateChange(async (event, session) => {
      if (session?.user) {
        setIsGuestMode(false);
        setUser(session.user);
        await loadUserProfile(session.user);
        setScreen('chats');
      } else if (!isGuestMode) {
        setUser(null);
        setUserProfile(null);
        setChats([]);
        setScreen('login');
      }
    });

    return () => subscription.unsubscribe();
  }, [isGuestMode]);

  const handleGuestContinue = () => {
    setIsGuestMode(true);
    setUser({ id: LOCAL_GUEST_ID } as User);
    setUserProfile({
      uid: LOCAL_GUEST_ID,
      displayName: 'Guest User',
      photoURL: 'https://picsum.photos/seed/guest-local/200',
      phoneNumber: '',
      status: 'offline'
    });
    setChats([]);
    setScreen('chats');
  };

  const loadUserProfile = async (currentUser: User) => {
    let profile: UserProfile;
    
    // Get public profile
    const { data: userData, error: userError } = await db.users.get(currentUser.id);
    
    if (userError || !userData) {
      // Create new profile
      profile = {
        uid: currentUser.id,
        phoneNumber: currentUser.phone || '',
        displayName: 'User ' + currentUser.id.slice(0, 4),
        photoURL: `https://picsum.photos/seed/${currentUser.id}/200`,
        status: 'online'
      };
      
      // Create public profile
      await db.users.create({
        uid: profile.uid,
        display_name: profile.displayName,
        photo_url: profile.photoURL,
        status: profile.status,
        last_seen: serverTimestamp()
      });
      
      // Create private profile
      await db.usersPrivate.create({
        uid: profile.uid,
        phone_number: profile.phoneNumber,
        updated_at: serverTimestamp()
      });
    } else {
      // Get private data
      const { data: privateData } = await db.usersPrivate.get(currentUser.id);
      
      profile = {
        uid: userData.uid,
        displayName: userData.display_name,
        photoURL: userData.photo_url,
        status: userData.status,
        phoneNumber: privateData?.phone_number || ''
      };
    }
    
    setUserProfile(profile);
    
    // Load chats
    loadChats(currentUser.id);
    
    // Subscribe to incoming calls
    subscribeToCalls(currentUser.id);
  };

  const loadChats = async (userId: string) => {
    try {
      const { data, error } = await db.chats.getByParticipant(userId);
      
      if (error) throw error;
      
      const chatList = await Promise.all((data || []).map(async (chatDoc: any) => {
        const otherParticipantId = chatDoc.participants?.find((p: string) => p !== userId);
        
        let name = chatDoc.name || 'Chat';
        let avatar = chatDoc.avatar || 'https://picsum.photos/seed/chat/200';

        if (!chatDoc.is_group && otherParticipantId) {
          try {
            const { data: otherUser } = await db.users.get(otherParticipantId);
            if (otherUser) {
              name = otherUser.display_name;
              avatar = otherUser.photo_url;
            }
          } catch (error) {
            console.warn("Could not fetch other participant profile:", error);
          }
        }

        const lastMessageTime = chatDoc.last_message_time ? new Date(chatDoc.last_message_time) : null;

        return {
          id: chatDoc.id,
          name,
          avatar,
          lastMessage: chatDoc.last_message || 'No messages yet',
          time: lastMessageTime ? new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: 'numeric' }).format(lastMessageTime) : '',
          participants: chatDoc.participants,
          isGroup: chatDoc.is_group
        } as Chat;
      }));
      
      setChats(chatList);
      
      // Subscribe to chat changes
      const chatSub = db.chats.subscribe(userId, () => {
        loadChats(userId);
      });
      
      setChatSubscriptions(prev => [...prev, chatSub]);
      
    } catch (error) {
      handleSupabaseError(error, 'LIST', 'chats');
    }
  };

  const subscribeToCalls = (userId: string) => {
    const callSub = db.calls.subscribe(userId, async (payload) => {
      if (payload.eventType === 'INSERT' && payload.new) {
        const callData = payload.new;
        try {
          const { data: callerProfile } = await db.users.get(callData.caller_id);
          
          setActiveCall({
            id: callData.id,
            ...callData,
            callerName: callerProfile?.display_name,
            callerAvatar: callerProfile?.photo_url
          } as Call);
          setScreen('incoming-call');
        } catch (error) {
          handleSupabaseError(error, 'GET', `users/${callData.caller_id}`);
        }
      }
    });
    
    setChatSubscriptions(prev => [...prev, callSub]);
  };

  const handleChatSelect = (chat: Chat) => {
    setSelectedChat(chat);
    setScreen('chat-detail');
  };

  const handleVideoCall = async () => {
    if (!user || !selectedChat || !userProfile) return;
    const otherParticipantId = selectedChat.participants.find(p => p !== user.id);
    if (!otherParticipantId) return;

    try {
      const { data, error } = await db.calls.create({
        caller_id: user.id,
        receiver_id: otherParticipantId,
        status: 'ringing',
        type: 'video',
        timestamp: serverTimestamp()
      });

      if (error) throw error;

      setActiveCall({
        id: data.id,
        caller_id: user.id,
        receiver_id: otherParticipantId,
        status: 'ringing',
        type: 'video',
        timestamp: new Date().toISOString(),
        callerName: userProfile.displayName,
        callerAvatar: userProfile.photoURL
      });
      setScreen('video-call');

      // Subscribe to call status changes
      const callSub = db.calls.subscribeById(data.id, (payload) => {
        if (payload.eventType === 'UPDATE') {
          const updatedData = payload.new;
          if (updatedData.status === 'ended' || updatedData.status === 'rejected') {
            setActiveCall(null);
            setScreen('chat-detail');
            if (callSub) supabase.removeChannel(callSub);
          } else if (updatedData.status === 'active') {
            setActiveCall(prev => prev ? { ...prev, status: 'active' } : null);
          }
        }
      });
      
      setChatSubscriptions(prev => [...prev, callSub]);
    } catch (error) {
      handleSupabaseError(error, 'CREATE', 'calls');
    }
  };

  const handleAcceptCall = async () => {
    if (!activeCall) return;
    try {
      await db.calls.update(activeCall.id, {
        status: 'active'
      });
      setScreen('video-call');
    } catch (error) {
      handleSupabaseError(error, 'UPDATE', `calls/${activeCall.id}`);
    }
  };

  const handleRejectCall = async () => {
    if (!activeCall) return;
    try {
      await db.calls.update(activeCall.id, {
        status: 'rejected'
      });
      setActiveCall(null);
      setScreen('chats');
    } catch (error) {
      handleSupabaseError(error, 'UPDATE', `calls/${activeCall.id}`);
    }
  };

  const handleEndCall = async () => {
    if (!activeCall) return;
    try {
      await db.calls.update(activeCall.id, {
        status: 'ended'
      });
      setActiveCall(null);
      setScreen('chat-detail');
    } catch (error) {
      handleSupabaseError(error, 'UPDATE', `calls/${activeCall.id}`);
    }
  };

  const handleLogout = async () => {
    // Clean up subscriptions
    chatSubscriptions.forEach(sub => {
      if (sub) supabase.removeChannel(sub);
    });
    setChatSubscriptions([]);

    if (isGuestMode) {
      setIsGuestMode(false);
      setUser(null);
      setUserProfile(null);
      setChats([]);
      setScreen('login');
      return;
    }
    
    await auth.signOut();
    setActiveCall(null);
  };

  const handleStartChat = async (otherUser: UserProfile) => {
    if (!user) return;
    
    // Check if chat already exists
    const existingChat = chats.find(c => !c.isGroup && c.participants.includes(otherUser.uid));
    if (existingChat) {
      handleChatSelect(existingChat);
      setIsNewChatModalOpen(false);
      return;
    }

    // Create new chat
    try {
      const { data, error } = await db.chats.create({
        participants: [user.id, otherUser.uid],
        is_group: false,
        last_message: 'Started a new conversation',
        last_message_time: serverTimestamp(),
        created_at: serverTimestamp()
      });
      
      if (error) throw error;
      
      const newChat: Chat = {
        id: data.id,
        name: otherUser.displayName,
        avatar: otherUser.photoURL,
        lastMessage: 'Started a new conversation',
        time: 'Just now',
        participants: [user.id, otherUser.uid],
        isGroup: false
      };
      
      handleChatSelect(newChat);
      setIsNewChatModalOpen(false);
    } catch (error) {
      handleSupabaseError(error, 'CREATE', 'chats');
    }
  };

  const openNewChatModal = async () => {
    if (isGuestMode) {
      alert('Guest mode has no contacts list. Sign in with phone to chat with real users.');
      return;
    }

    setIsNewChatModalOpen(true);
    // Fetch users
    try {
      const { data, error } = await db.users.getAll();
      if (error) throw error;
      const users = (data || [])
        .map(u => ({
          uid: u.uid,
          displayName: u.display_name,
          photoURL: u.photo_url,
          phoneNumber: u.phone_number || '',
          status: u.status
        } as UserProfile))
        .filter(u => u.uid !== user?.id);
      setAllUsers(users);
    } catch (error) {
      handleSupabaseError(error, 'LIST', 'users');
    }
  };

  const handleLoginContinue = async (phone: string) => {
    try {
      // Send OTP using Supabase Auth
      const { data, error } = await auth.signInWithOtp({
        phone,
        options: {
          channel: 'sms'
        }
      });
      
      if (error) throw error;
      
      // Store the phone for verification
      setPhoneNumber(phone);
      // In Supabase, we get a hash from the response that we need to verify with
      // The verification happens in the verify screen
      setScreen('verify');
    } catch (error: any) {
      console.error('Phone Auth Error:', error);
      
      if (error.message?.includes('not enabled')) {
        alert('Phone authentication is not enabled. Please enable it in your Supabase Dashboard under Authentication > Providers > Phone.');
      } else if (error.message?.includes('Invalid phone number')) {
        alert('Invalid phone number format. Please include country code (e.g., +1).');
      } else if (error.message?.includes('rate limited')) {
        alert('Too many attempts. Please wait a few minutes.');
      } else {
        alert(`Error: ${error.message || 'Failed to send SMS. Please check your Supabase Console settings.'}`);
      }
    }
  };

  const handleVerifyOTP = async (otp: string) => {
    try {
      const { data, error } = await auth.verifyOtp({
        phone: phoneNumber,
        token: otp,
        type: 'sms'
      });
      
      if (error) throw error;
      
      // User will be automatically logged in via onAuthStateChange listener
    } catch (error: any) {
      console.error('OTP Verification Error:', error);
      if (error.message?.includes('invalid')) {
        throw new Error('Invalid verification code. Please try again.');
      } else if (error.message?.includes('expired')) {
        throw new Error('Verification code has expired. Please request a new one.');
      } else {
        throw new Error(error.message || 'Failed to verify code.');
      }
    }
  };

  // Cleanup subscriptions on unmount
  useEffect(() => {
    return () => {
      chatSubscriptions.forEach(sub => {
        if (sub) supabase.removeChannel(sub);
      });
    };
  }, []);

  return (
    <Layout>
      <AnimatePresence mode="wait">
        {screen === 'login' && (
          <LoginScreen key="login" onContinue={handleLoginContinue} onGuestContinue={handleGuestContinue} />
        )}
        {screen === 'verify' && (
          <VerifyScreen 
            key="verify" 
            phoneNumber={phoneNumber} 
            onVerify={handleVerifyOTP} 
            onBack={() => setScreen('login')}
          />
        )}
        {screen === 'chats' && (
          <ChatListScreen 
            key="chats" 
            chats={chats} 
            onChatSelect={handleChatSelect} 
            onLogout={handleLogout}
            onNewChat={openNewChatModal}
            currentUserProfile={userProfile}
          />
        )}
        {screen === 'chat-detail' && selectedChat && (
          <ChatDetailScreen 
            key="chat-detail" 
            chat={selectedChat} 
            onBack={() => setScreen('chats')} 
            onVideoCall={handleVideoCall}
            currentUser={user}
          />
        )}
      </AnimatePresence>

      {screen === 'incoming-call' && activeCall && (
        <IncomingCallScreen 
          call={activeCall} 
          onAccept={handleAcceptCall} 
          onReject={handleRejectCall} 
        />
      )}

      {screen === 'video-call' && activeCall && (
        <VideoCallScreen 
          call={activeCall} 
          onEndCall={handleEndCall} 
          currentUserProfile={userProfile}
        />
      )}

      {isNewChatModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white rounded-3xl w-full max-w-md overflow-hidden shadow-2xl"
          >
            <div className="p-6 border-b border-slate-100 flex justify-between items-center">
              <h3 className="text-xl font-bold">New Chat</h3>
              <button 
                onClick={() => setIsNewChatModalOpen(false)}
                className="p-2 hover:bg-slate-100 rounded-full transition-colors"
              >
                <X size={20} />
              </button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto p-2">
              {allUsers.length === 0 ? (
                <div className="p-8 text-center text-slate-400">
                  <Users size={48} className="mx-auto mb-3 opacity-20" />
                  <p>No other users found</p>
                </div>
              ) : (
                allUsers.map(u => (
                  <button
                    key={u.uid}
                    onClick={() => handleStartChat(u)}
                    className="w-full flex items-center gap-4 p-3 hover:bg-primary/5 rounded-2xl transition-all group"
                  >
                    <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-transparent group-hover:border-primary/30 transition-all">
                      <img src={u.photoURL} alt={u.displayName} className="w-full h-full object-cover" />
                    </div>
                    <div className="text-left">
                      <p className="font-bold text-slate-800">{u.displayName}</p>
                      <p className="text-xs text-slate-400">{u.phoneNumber}</p>
                    </div>
                    <div className="ml-auto opacity-0 group-hover:opacity-100 transition-opacity">
                      <div className="w-8 h-8 rounded-full bg-primary text-white flex items-center justify-center">
                        <Plus size={18} />
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </motion.div>
        </div>
      )}
    </Layout>
  );
}

