import React, { createContext, useContext, useMemo, useState } from 'react';

type LanguageContextValue = {
  currentLanguage: string;
  setLanguage: (lang: string) => void;
  t: (key: string) => string;
};

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

const FALLBACK_TRANSLATIONS: Record<string, string> = {
  enter_phone: 'Please enter your phone number.',
  invalid_phone: 'Please enter a valid phone number.',
  otp_sent: 'OTP sent to',
  enter_otp_code: 'Enter the 6-digit OTP code.',
  phone_verified: 'Phone verified successfully.',
  invalid_otp: 'Invalid OTP. Please try again.'
};

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [currentLanguage, setCurrentLanguage] = useState('en');

  const value = useMemo<LanguageContextValue>(() => ({
    currentLanguage,
    setLanguage: setCurrentLanguage,
    t: (key: string) => FALLBACK_TRANSLATIONS[key] || key
  }), [currentLanguage]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return ctx;
}
