import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { 
  auth,
  signInWithGoogle,
  loginAnonymously,
  signOut, 
  onAuthStateChanged, 
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  verifyPasswordResetCode,
  confirmPasswordReset,
  updateProfile,
  User,
  initializeRecaptcha,
  sendPhoneOTP,
  verifyPhoneOTP,
  clearPhoneOTPState
} from '../firebase';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: () => Promise<void>;
  loginWithEmail: (email: string, pass: string) => Promise<void>;
  registerWithEmail: (email: string, pass: string) => Promise<void>;
  loginAnonymously: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  validateResetCode: (oobCode: string) => Promise<string>;
  completePasswordReset: (oobCode: string, newPassword: string) => Promise<void>;
  logout: () => Promise<void>;
  // Phone OTP methods
  initRecaptcha: (containerId: string) => void;
  sendPhoneCode: (phoneNumber: string) => Promise<void>;
  verifyPhoneCode: (otp: string) => Promise<void>;
  clearPhoneState: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);
const LOCAL_GUEST_FLAG = 'deepthinkLocalGuestActive';

function createLocalGuestUser(): User {
  return {
    uid: 'guest-local',
    displayName: 'Guest User',
    email: null,
    photoURL: null,
    isAnonymous: true,
  } as User;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        localStorage.removeItem(LOCAL_GUEST_FLAG);
        setUser(firebaseUser);
      } else if (localStorage.getItem(LOCAL_GUEST_FLAG) === 'true') {
        setUser(createLocalGuestUser());
      } else {
        setUser(null);
      }
      setLoading(false);
    });

    return () => {
      unsubscribe();
    };
  }, []);

  const login = async () => {
    try {
      await signInWithGoogle();
    } catch (error) {
      console.error("Login failed:", error);
      throw error;
    }
  };

  const loginWithEmail = async (email: string, pass: string) => {
    try {
      await signInWithEmailAndPassword(auth, email, pass);
    } catch (error) {
      console.error("Email login failed:", error);
      throw error;
    }
  };

  const registerWithEmail = async (email: string, pass: string) => {
    try {
      await createUserWithEmailAndPassword(auth, email, pass);
    } catch (error) {
      console.error("Email registration failed:", error);
      throw error;
    }
  };

  const loginAnon = async () => {
    try {
      await loginAnonymously();
    } catch (error: any) {
      if (error?.code === 'auth/operation-not-allowed') {
        localStorage.setItem(LOCAL_GUEST_FLAG, 'true');
        setUser(createLocalGuestUser());
        return;
      }
      console.error("Anonymous login failed:", error);
      throw error;
    }
  };

  const resetPassword = async (email: string) => {
    try {
      // Generate reset links that route back to this app after completion.
      await sendPasswordResetEmail(auth, email, {
        url: `${window.location.origin}/?mode=resetPassword`,
        handleCodeInApp: true,
      });
    } catch (error) {
      console.error("Password reset failed:", error);
      throw error;
    }
  };

  const validateResetCode = async (oobCode: string) => {
    try {
      return await verifyPasswordResetCode(auth, oobCode);
    } catch (error) {
      console.error("Reset code validation failed:", error);
      throw error;
    }
  };

  const completePasswordReset = async (oobCode: string, newPassword: string) => {
    try {
      await confirmPasswordReset(auth, oobCode, newPassword);
    } catch (error) {
      console.error("Confirm password reset failed:", error);
      throw error;
    }
  };

  const logout = async () => {
    if (user?.uid === 'guest-local') {
      localStorage.removeItem(LOCAL_GUEST_FLAG);
      setUser(null);
      return;
    }

    try {
      await signOut(auth);
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  const initRecaptcha = (containerId: string) => {
    try {
      initializeRecaptcha(containerId);
    } catch (error) {
      console.error("Recaptcha initialization failed:", error);
      throw error;
    }
  };

  const sendPhoneCode = async (phoneNumber: string) => {
    try {
      await sendPhoneOTP(phoneNumber);
    } catch (error) {
      console.error("Phone OTP send failed:", error);
      throw error;
    }
  };

  const verifyPhoneCode = async (otp: string) => {
    try {
      await verifyPhoneOTP(otp);
    } catch (error) {
      console.error("Phone OTP verify failed:", error);
      throw error;
    }
  };

  const clearPhoneState = () => {
    clearPhoneOTPState();
  };

  return (
    <AuthContext.Provider value={{ 
      user, 
      loading, 
      login, 
      loginWithEmail, 
      registerWithEmail, 
      loginAnonymously: loginAnon, 
      resetPassword, 
      validateResetCode, 
      completePasswordReset, 
      logout,
      initRecaptcha,
      sendPhoneCode,
      verifyPhoneCode,
      clearPhoneState
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

