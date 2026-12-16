import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  throw new Error('Faltan EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY. Copia .env.example como .env.');
}

export const supabase = createClient(url, anonKey, {
  auth: {
    storage: Platform.OS === 'web' ? undefined : AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
});

// Renueva la sesión solo mientras la app está abierta
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

// ---------- Tipos de las tablas/vistas que usa la app ----------
export type Role = 'cliente' | 'mesero';

export type Profile = {
  id: string;
  full_name: string;
  avatar_url: string | null;
  role: Role | null;
};

export type WaiterPublic = {
  id: string;
  handle: string;
  bio: string;
  verified: boolean;
  created_at: string;
  full_name: string;
  avatar_url: string | null;
  restaurant_id: string | null;
  restaurant_name: string | null;
  tips_count: number;
  avg_rating: number;
  reviews_count: number;
  recommend_pct: number;
};

export type NearbyWaiter = {
  id: string;
  full_name: string;
  avatar_url: string | null;
  restaurant_name: string | null;
  avg_rating: number;
  reviews_count: number;
  lat: number;
  lng: number;
  distance_m: number;
};

export type Review = {
  id: string;
  waiter_id: string;
  rating: number;
  comment: string | null;
  paid_at: string | null;
  client_name: string;
};

export type Restaurant = { id: string; name: string; address: string; lat: number; lng: number; radius_m: number };

export type TipStatus = 'pendiente' | 'aprobada' | 'rechazada' | 'anulada' | 'error';

export type Tip = {
  id: string;
  waiter_id: string;
  client_id: string;
  amount_cents: number;
  net_cents: number;
  rating: number | null;
  comment: string | null;
  status: TipStatus;
  payment_method: string | null;
  created_at: string;
  paid_at: string | null;
};
