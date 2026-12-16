import { Redirect } from 'expo-router';
import { useAuth } from '../lib/auth';

/** Punto de entrada: manda a cada quien a su pantalla inicial */
export default function Index() {
  const { session, profile } = useAuth();
  if (!session) return <Redirect href="/bienvenida" />;
  if (!profile?.role) return <Redirect href="/rol" />;
  return <Redirect href={profile.role === 'mesero' ? '/inicio' : '/mapa'} />;
}
