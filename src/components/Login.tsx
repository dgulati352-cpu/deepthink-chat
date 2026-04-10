import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { SUPPORTED_LANGUAGES } from '../config/languages';
import { motion, AnimatePresence } from 'motion/react';
import { Zap, LogIn, Mail, Lock, ArrowRight, Chrome, UserCircle, Eye, EyeOff, CheckCircle2, Phone, Send, Smartphone, Globe } from 'lucide-react';

export default function Login() {
  const { login, loginWithEmail, loginAnonymously, resetPassword, validateResetCode, completePasswordReset, initRecaptcha, sendPhoneCode, verifyPhoneCode, clearPhoneState, loading: authLoading } = useAuth();
  const { currentLanguage, setLanguage, t } = useLanguage();
  const [showPassword, setShowPassword] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isResetMode, setIsResetMode] = useState(false);
  const [loginMode, setLoginMode] = useState<'email' | 'phone'>('email'); // 'email' or 'phone'
  const [phoneOTPStep, setPhoneOTPStep] = useState<'input' | 'verify'>('input'); // 'input' for phone, 'verify' for OTP
  const [oobCode, setOobCode] = useState('');
  const [resetAccountEmail, setResetAccountEmail] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [countryCode, setCountryCode] = useState('+1');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [resetCooldown, setResetCooldown] = useState(0);
  const [otpSentTime, setOtpSentTime] = useState(0);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    const code = params.get('oobCode');

    if (mode !== 'resetPassword' || !code) return;

    setIsResetMode(true);
    setOobCode(code);
    setIsProcessing(true);
    setError('');
    setSuccess('');

    validateResetCode(code)
      .then((accountEmail) => {
        setResetAccountEmail(accountEmail || '');
        setEmail(accountEmail || '');
      })
      .catch(() => {
        setError('This reset link is invalid or expired. Request a new one from Forgot Password.');
      })
      .finally(() => {
        setIsProcessing(false);
      });
  }, [validateResetCode]);

  useEffect(() => {
    let timer: number;
    if (resetCooldown > 0) {
      timer = window.setInterval(() => {
        setResetCooldown((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [resetCooldown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isResetMode) {
      setError('');
      setSuccess('');

      if (!oobCode) {
        setError('Reset code is missing. Request a new reset link.');
        return;
      }

      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }

      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }

      setIsProcessing(true);
      try {
        await completePasswordReset(oobCode, password);
        setSuccess('Password reset successful. You can now sign in with your new password.');
        setIsResetMode(false);
        setPassword('');
        setConfirmPassword('');
        setOobCode('');
        window.history.replaceState({}, document.title, window.location.pathname);
      } catch (err: any) {
        let message = 'Unable to reset password.';
        if (err.code === 'auth/expired-action-code' || err.code === 'auth/invalid-action-code') {
          message = 'This reset link is invalid or expired. Request a new one.';
        } else if (err.code === 'auth/weak-password') {
          message = 'Choose a stronger password.';
        }
        setError(message);
      } finally {
        setIsProcessing(false);
      }
      return;
    }

    setError('');
    setSuccess('');
    setIsProcessing(true);
    try {
      await loginWithEmail(email, password);
    } catch (err: any) {
      let message = 'Unable to sign in right now.';
      if (err?.code === 'auth/operation-not-allowed') {
        message = 'Email/password sign-in is not enabled for this Firebase project.';
      } else if (err?.code === 'auth/invalid-credential' || err?.code === 'auth/wrong-password' || err?.code === 'auth/user-not-found') {
        message = 'Invalid email or password.';
      } else if (err?.code === 'auth/invalid-email') {
        message = 'Please enter a valid email address.';
      } else if (err?.code === 'auth/too-many-requests') {
        message = 'Too many attempts. Please wait and try again.';
      }
      setError(message);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleGuestLogin = async () => {
    setError('');
    setSuccess('');
    setIsProcessing(true);
    try {
      await loginAnonymously();
    } catch (err: any) {
      if (err?.code === 'auth/admin-restricted-operation') {
        setError('Guest login is restricted by Firebase project settings.');
      } else {
        setError(err.message || 'Guest login failed');
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleForgotPassword = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Please enter your email address first.');
      return;
    }
    
    if (resetCooldown > 0) {
      setError(`Please wait ${resetCooldown}s before requesting another link.`);
      return;
    }

    // Basic email validation
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setError('');
    setSuccess('');
    setIsProcessing(true);
    console.log("Attempting password reset for:", trimmedEmail);
    try {
      await resetPassword(trimmedEmail);
      setSuccess('Link sent! TIP: If it fails, right-click the button in your email, "Copy Link", and paste it into a new tab.');
      setResetCooldown(120);
    } catch (err: any) {
      console.error("Forgot password error:", err);
      let message = 'Failed to send reset email';
      if (err.code === 'auth/user-not-found') {
        message = 'No account found with this email address.';
      } else if (err.code === 'auth/invalid-email') {
        message = 'The email address is badly formatted.';
      } else if (err.code === 'auth/too-many-requests') {
        message = 'Too many requests. Please wait 5 minutes.';
      } else if (err.code === 'auth/invalid-continue-uri') {
        message = 'Reset link configuration is invalid. Please contact support.';
      } else if (err.code === 'auth/unauthorized-continue-uri') {
        message = 'Current domain is not authorized in Firebase Auth settings.';
      } else if (err.message?.includes('expired') || err.message?.includes('used')) {
        message = 'Link expired. Please wait 2 mins and request ONLY ONE new link.';
      }
      setError(message);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleForgotEmail = () => {
    setError('For security, we cannot look up emails. Try signing in with Google or check your browser\'s saved passwords.');
    setSuccess('');
  };

  const handlePhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (phoneOTPStep === 'input') {
      // Step 1: Send OTP
      const fullPhoneNumber = countryCode + phoneNumber.replace(/\D/g, '');
      
      if (!phoneNumber.trim()) {
        setError(t('enter_phone'));
        return;
      }

      if (phoneNumber.replace(/\D/g, '').length < 6) {
        setError(t('invalid_phone'));
        return;
      }

      setError('');
      setSuccess('');
      setIsProcessing(true);

      try {
        // Initialize recaptcha on first use
        if (!document.getElementById('recaptcha-container')) {
          const container = document.createElement('div');
          container.id = 'recaptcha-container';
          container.style.marginTop = '16px';
          document.querySelector('.recaptcha-placeholder')?.appendChild(container);
        }
        
        initRecaptcha('recaptcha-container');
        await sendPhoneCode(fullPhoneNumber);
        setSuccess(`${t('otp_sent')} ${countryCode}${phoneNumber}`);
        setPhoneOTPStep('verify');
        setOtpSentTime(Date.now());
      } catch (err: any) {
        let message = 'Failed to send OTP. Please try again.';
        if (err.message?.includes('invalid-phone-number')) {
          message = 'Invalid phone number. Please check and try again.';
        } else if (err.message?.includes('too-many-requests')) {
          message = 'Too many attempts. Please wait before trying again.';
        } else if (err.message?.includes('Recaptcha')) {
          message = 'Please complete the reCAPTCHA verification.';
        }
        setError(message);
      } finally {
        setIsProcessing(false);
      }
    } else {
      // Step 2: Verify OTP
      if (!otp || otp.length < 6) {
        setError(t('enter_otp_code'));
        return;
      }

      setError('');
      setSuccess('');
      setIsProcessing(true);

      try {
        await verifyPhoneCode(otp);
        setSuccess(t('phone_verified'));
        // Reset phone state
        setPhoneNumber('');
        setOtp('');
        setPhoneOTPStep('input');
        clearPhoneState();
      } catch (err: any) {
        let message = t('invalid_otp');
        if (err.message?.includes('invalid-verification-code')) {
          message = 'The OTP code you entered is incorrect.';
        } else if (err.message?.includes('too-many-requests')) {
          message = 'Too many failed attempts. Please request a new OTP.';
        }
        setError(message);
      } finally {
        setIsProcessing(false);
      }
    }
  };

  const handleResendOTP = async () => {
    setError('');
    setSuccess('');
    setOtp('');
    setPhoneOTPStep('input');
    clearPhoneState();
  };

  const handleGoogleLogin = async () => {
    setError('');
    setSuccess('');
    setIsProcessing(true);

    try {
      await login();
    } catch (err: any) {
      let message = 'Google sign-in failed. Please try again.';
      if (err?.code === 'auth/popup-closed-by-user') {
        message = 'Google sign-in was canceled before completion.';
      } else if (err?.code === 'auth/popup-blocked') {
        message = 'Popup was blocked. Allow popups for this site and try again.';
      } else if (err?.code === 'auth/operation-not-allowed') {
        message = 'Google provider is disabled in Firebase Authentication settings.';
      } else if (err?.code === 'auth/unauthorized-domain') {
        message = 'This domain is not authorized in Firebase Authentication.';
      } else if (err?.code === 'auth/invalid-api-key') {
        message = 'Firebase API key is invalid. Check VITE_FIREBASE_API_KEY.';
      } else if (typeof err?.message === 'string' && err.message.trim()) {
        message = err.message;
      }
      setError(message);
    } finally {
      setIsProcessing(false);
    }
  };

  const isLoading = authLoading || isProcessing;

  return (
    <div className="min-h-screen bg-[#050505] flex flex-col items-center justify-center p-6 text-white font-sans overflow-hidden perspective-1000">
      {/* Animated Background Elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/20 blur-[120px] rounded-full animate-pulse" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-blue-500/10 blur-[120px] rounded-full animate-pulse delay-700" />
      </div>

      <motion.div 
        initial={{ opacity: 0, rotateX: 20, y: 50 }}
        animate={{ opacity: 1, rotateX: 0, y: 0 }}
        transition={{ duration: 0.8, ease: "easeOut" }}
        className="w-full max-w-md z-10"
      >
        <div className="flex flex-col items-center gap-6 mb-10">
          <motion.div 
            whileHover={{ scale: 1.05, rotateY: 10 }}
            className="size-24 bg-primary p-5 rounded-[2rem] flex items-center justify-center text-white shadow-[0_20px_50px_rgba(var(--primary-rgb),0.3)] transform-gpu transition-transform"
          >
            <Zap size={56} fill="currentColor" />
          </motion.div>
          <div className="text-center space-y-1">
            <h1 className="text-5xl font-black tracking-tighter italic bg-gradient-to-b from-white to-white/50 bg-clip-text text-transparent">DEEPTHINK AI</h1>
            <p className="text-slate-400 font-medium tracking-widest text-xs uppercase">Enterprise Grade Intelligence</p>
          </div>
        </div>

        <motion.div 
          layout
          className="bg-slate-900/40 border border-white/10 p-8 rounded-[40px] backdrop-blur-2xl shadow-2xl relative overflow-hidden"
        >
          {/* Glass highlight */}
          <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />
          
          <div className="space-y-6">
            <div className="text-center space-y-2">
              <h2 className="text-2xl font-bold">{isResetMode ? t('set_new_password') : t('welcome_back')}</h2>
              <p className="text-sm text-slate-500">
                {isResetMode
                  ? t('create_new_password')
                  : t('sign_in_workspace')}
              </p>
            </div>

            {!isResetMode && (
              <div className="flex gap-2 bg-white/5 border border-white/10 rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => {
                    setLoginMode('email');
                    setError('');
                    setSuccess('');
                    setPhoneOTPStep('input');
                    clearPhoneState();
                  }}
                  className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-all ${
                    loginMode === 'email'
                      ? 'bg-primary text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <div className="flex items-center justify-center gap-1">
                    <Mail size={16} />
                    {t('email')}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginMode('phone');
                    setError('');
                    setSuccess('');
                  }}
                  className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-all ${
                    loginMode === 'phone'
                      ? 'bg-primary text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <div className="flex items-center justify-center gap-1">
                    <Smartphone size={16} />
                    {t('phone')}
                  </div>
                </button>
              </div>
            )}

            <AnimatePresence mode="wait">
              {error && (
                <motion.div 
                  key="error"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="bg-red-500/10 border border-red-500/20 text-red-400 text-xs p-3 rounded-xl text-center"
                >
                  {error}
                </motion.div>
              )}
              {success && (
                <motion.div 
                  key="success"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs p-3 rounded-xl text-center flex items-center justify-center gap-2"
                >
                  <CheckCircle2 size={14} />
                  {success}
                </motion.div>
              )}
            </AnimatePresence>

            <form onSubmit={loginMode === 'phone' ? handlePhoneSubmit : handleSubmit} className="space-y-4">
              <div className="space-y-4">
                {loginMode === 'email' && (
                  <>
                    <div className="relative group">
                      <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-primary transition-colors" size={18} />
                      <input 
                        type="email" 
                        placeholder={isResetMode ? t('account_email') : t('email_address')}
                        required={!isResetMode}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        disabled={isResetMode}
                        className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 pl-12 pr-4 text-sm focus:outline-none focus:border-primary/50 focus:bg-white/10 transition-all"
                      />
                    </div>
                    <div className="relative group">
                      <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-primary transition-colors" size={18} />
                      <input 
                        type={showPassword ? "text" : "password"} 
                        placeholder={t('password')}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 pl-12 pr-12 text-sm focus:outline-none focus:border-primary/50 focus:bg-white/10 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white transition-colors"
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>

                    {isResetMode && (
                      <div className="relative group">
                        <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-primary transition-colors" size={18} />
                        <input 
                          type={showPassword ? "text" : "password"}
                          placeholder={t('confirm_password')}
                          required
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 pl-12 pr-12 text-sm focus:outline-none focus:border-primary/50 focus:bg-white/10 transition-all"
                        />
                      </div>
                    )}
                  </>
                )}

                {loginMode === 'phone' && (
                  <>
                    {phoneOTPStep === 'input' ? (
                      <>
                        <div className="relative group">
                          <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-primary transition-colors" size={18} />
                          <select
                            value={countryCode}
                            onChange={(e) => setCountryCode(e.target.value)}
                            className="w-20 bg-white/5 border border-white/10 rounded-2xl py-4 pl-4 pr-2 text-sm focus:outline-none focus:border-primary/50 focus:bg-white/10 transition-all absolute left-0 top-0 bottom-0 z-10"
                          >
                            <option value="+1">+1</option>
                            <option value="+44">+44</option>
                            <option value="+91">+91</option>
                            <option value="+86">+86</option>
                            <option value="+33">+33</option>
                            <option value="+49">+49</option>
                            <option value="+81">+81</option>
                            <option value="+61">+61</option>
                            <option value="+55">+55</option>
                            <option value="+27">+27</option>
                          </select>
                          <input 
                            type="tel" 
                            placeholder={t('phone_number')}
                            required
                            value={phoneNumber}
                            onChange={(e) => setPhoneNumber(e.target.value)}
                            className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 pl-24 pr-4 text-sm focus:outline-none focus:border-primary/50 focus:bg-white/10 transition-all"
                          />
                        </div>
                      </>
                    ) : (
                      <div className="relative group">
                        <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-primary transition-colors" size={18} />
                        <input 
                          type="text" 
                          placeholder={t('enter_otp')}
                          required
                          value={otp}
                          onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          maxLength={6}
                          className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 pl-12 pr-4 text-sm focus:outline-none focus:border-primary/50 focus:bg-white/10 transition-all text-center text-2xl tracking-widest"
                        />
                      </div>
                    )}
                  </>
                )}
              </div>

              <button 
                type="submit"
                disabled={isLoading}
                className="w-full bg-primary text-white py-4 rounded-2xl font-bold flex items-center justify-center gap-2 hover:bg-primary/90 transition-all active:scale-[0.98] shadow-lg shadow-primary/20 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isResetMode ? (
                  <>
                    <Lock size={18} />
                    {isLoading ? t('processing') : t('update_password_btn')}
                  </>
                ) : loginMode === 'phone' ? (
                  <>
                    {phoneOTPStep === 'input' ? <Send size={18} /> : <CheckCircle2 size={18} />}
                    {isLoading ? t('processing') : (phoneOTPStep === 'input' ? t('send_otp') : t('verify_otp'))}
                  </>
                ) : (
                  <>
                    <LogIn size={18} />
                    {isLoading ? t('processing') : t('sign_in_btn')}
                  </>
                )}
                {!isLoading && <ArrowRight size={18} className="ml-1" />}
              </button>

              {loginMode === 'phone' && phoneOTPStep === 'verify' && (
                <button
                  type="button"
                  onClick={handleResendOTP}
                  disabled={isLoading}
                  className="w-full text-sm text-slate-400 hover:text-white transition-colors py-2"
                >
                  {t('resend_otp')}
                </button>
              )}
            </form>

            {loginMode === 'phone' && phoneOTPStep === 'input' && (
              <div className="recaptcha-placeholder"></div>
            )}

            {!isResetMode && loginMode === 'email' && (
            <div className="relative py-2">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-white/5"></div>
              </div>
              <div className="relative flex justify-center text-[10px] uppercase font-bold tracking-widest">
                <span className="bg-[#0a0a0a] px-4 text-slate-600">{t('or_continue')}</span>
              </div>
            </div>
            )}

            {!isResetMode && loginMode === 'email' && (
            <div className="grid grid-cols-2 gap-3">
              <button 
                type="button"
                onClick={handleGoogleLogin}
                disabled={isLoading}
                className="flex items-center justify-center gap-2 bg-white/5 border border-white/10 text-white py-3.5 rounded-2xl font-bold text-xs hover:bg-white/10 transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Chrome size={16} className="text-blue-400" />
                {t('google')}
              </button>
              <button 
                onClick={handleGuestLogin}
                disabled={isLoading}
                className="flex items-center justify-center gap-2 bg-white/5 border border-white/10 text-white py-3.5 rounded-2xl font-bold text-xs hover:bg-white/10 transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <UserCircle size={16} className="text-emerald-400" />
                {t('guest')}
              </button>
            </div>
            )}
          </div>
        </motion.div>

        <div className="pt-12 flex flex-col gap-6">
          <div className="text-slate-600 text-[10px] font-bold uppercase tracking-widest flex justify-center gap-8">
            <span className="hover:text-slate-400 cursor-pointer transition-colors">{t('privacy_policy')}</span>
            <span className="hover:text-slate-400 cursor-pointer transition-colors">{t('terms_service')}</span>
            <span className="hover:text-slate-400 cursor-pointer transition-colors">{t('security')}</span>
          </div>

          {/* Language Selector */}
          <div className="flex items-center justify-center gap-2">
            <Globe size={14} className="text-slate-500" />
            <select 
              value={currentLanguage}
              onChange={(e) => setLanguage(e.target.value as any)}
              className="bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-xs text-slate-300 hover:text-white hover:bg-white/10 transition-all cursor-pointer focus:outline-none focus:border-primary/50"
            >
              {Object.entries(SUPPORTED_LANGUAGES).map(([code, lang]) => (
                <option key={code} value={code}>
                  {lang.flag} {lang.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </motion.div>

      <style dangerouslySetInnerHTML={{ __html: `
        .perspective-1000 {
          perspective: 1000px;
        }
        .transform-gpu {
          transform-style: preserve-3d;
        }
      `}} />
    </div>
  );
}
