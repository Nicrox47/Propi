import type { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { registerForPush, unregisterPush } from './push';
import { stopBackgroundShift } from './shiftTask';
import { supabase, type Profile, type Role } from './supabase';

WebBrowser.maybeCompleteAuthSession();

type AuthState = {
  loading: boolean;
  session: Session | null;
  profile: Profile | null;
  refreshProfile: () => Promise<void>;
  setRole: (role: Role) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  sendEmailCode: (email: string) => Promise<void>;
  verifyEmailCode: (email: string, code: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setProfile(null);
      return;
    }
    const { data } = await supabase.from('profiles').select('id, full_name, avatar_url, role').eq('id', userId).maybeSingle();
    setProfile((data as Profile | null) ?? null);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      await loadProfile(data.session?.user.id);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      loadProfile(s?.user.id);
    });
    return () => sub.subscription.unsubscribe();
  }, [loadProfile]);

  // Con sesión iniciada, este celular queda listo para recibir notificaciones
  const userId = session?.user.id;
  useEffect(() => {
    if (userId) registerForPush();
  }, [userId]);

  const value = useMemo<AuthState>(
    () => ({
      loading,
      session,
      profile,
      refreshProfile: () => loadProfile(session?.user.id),

      setRole: async (role) => {
        if (!session) return;
        const { error } = await supabase.from('profiles').update({ role }).eq('id', session.user.id);
        if (error) throw error;
        await loadProfile(session.user.id);
      },

      // Google: abre el navegador del sistema y vuelve a la app con propi://auth
      signInWithGoogle: async () => {
        const redirectTo = Linking.createURL('auth');
        const { data, error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo, skipBrowserRedirect: true },
        });
        if (error) throw error;
        const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
        if (result.type !== 'success') return; // el usuario cerró la ventana
        const code = new URL(result.url).searchParams.get('code');
        if (!code) throw new Error('Google no devolvió el código de acceso');
        const { error: exErr } = await supabase.auth.exchangeCodeForSession(code);
        if (exErr) throw exErr;
      },

      // Correo: código de 6 dígitos, sin contraseñas
      sendEmailCode: async (email) => {
        const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
        if (error) throw error;
      },
      verifyEmailCode: async (email, code) => {
        const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' });
        if (error) throw error;
      },

      signOut: async () => {
        // Si era mesero en turno, deja de compartir ubicación antes de salir
        await stopBackgroundShift();
        await supabase.rpc('end_my_shift').then(
          () => {},
          () => {},
        );
        await unregisterPush().catch(() => {});
        await supabase.auth.signOut();
      },
    }),
    [loading, session, profile, loadProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  return ctx;
}
