import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

export type AppRole = 'teacher' | 'parent';

interface AuthContextType {
  session: Session | null;
  user: User | null;
  role: AppRole | null;
  roleLoading: boolean;
  loading: boolean;
  signUp: (email: string, password: string) => Promise<{ error: string | null }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  registerParent: (childName: string, admissionNumber: string, className: string, section: string) => Promise<{ error: string | null }>;
  validateParentInfo: (childName: string, admissionNumber: string, className: string, section: string) => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [roleLoading, setRoleLoading] = useState(true);
  const [loading, setLoading] = useState(true);

  const loadRole = async (userId: string) => {
    const { data } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .maybeSingle();
    setRole((data?.role as AppRole | undefined) ?? 'teacher');
    setRoleLoading(false);
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setUser(data.session?.user ?? null);
      setLoading(false);
      if (data.session?.user) loadRole(data.session.user.id);
      else setRoleLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, newSession) => {
      (async () => {
        if (event === 'SIGNED_OUT') {
          setLoading(true);
          setSession(null);
          setUser(null);
          setRole(null);
          setRoleLoading(false);
          setLoading(false);
          return;
        }
        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') {
          setSession(newSession);
          setUser(newSession?.user ?? null);
          setLoading(false);
          if (newSession?.user) loadRole(newSession.user.id);
          else {
            setRole(null);
            setRoleLoading(false);
          }
        }
      })();
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  const signUp = async (email: string, password: string) => {
    await supabase.auth.signOut();
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) return { error: error.message };
    if (!data.session) {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) return { error: signInError.message };
    }
    return { error: null };
  };

  const signIn = async (email: string, password: string) => {
    await supabase.auth.signOut();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error?.message ?? null };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  const validateParentInfo = async (childName: string, admissionNumber: string, className: string, section: string) => {
    const { data, error } = await supabase.rpc('validate_parent_info', {
      p_child_name: childName,
      p_admission_number: admissionNumber,
      p_class: className,
      p_section: section,
    });
    return !error && data === true;
  };

  const registerParent = async (childName: string, admissionNumber: string, className: string, section: string) => {
    const { error } = await supabase.rpc('register_parent', {
      p_child_name: childName,
      p_admission_number: admissionNumber,
      p_class: className,
      p_section: section,
    });
    if (error) {
      return { error: 'We could not match that child name and admission number. Please check with the school office.' };
    }
    setRole('parent');
    return { error: null };
  };

  return (
    <AuthContext.Provider
      value={{
        session, user, role, roleLoading, loading, signUp, signIn, signOut,
        registerParent, validateParentInfo,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
