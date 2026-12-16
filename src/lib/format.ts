/** 1000000 centavos → "$10.000" */
export function money(cents: number): string {
  const pesos = Math.round(cents / 100);
  return '$' + pesos.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return ((parts[0][0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase();
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || 'tu mesero';
}

export function distance(m: number): string {
  if (m < 1000) return `${Math.max(5, Math.round(m / 5) * 5)} m`;
  return `${(m / 1000).toFixed(1).replace('.', ',')} km`;
}

export function timeAgo(iso: string | null): string {
  if (!iso) return '';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'Hace un momento';
  if (s < 3600) return `Hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `Hace ${Math.floor(s / 3600)} h`;
  const d = Math.floor(s / 86400);
  if (d < 7) return d === 1 ? 'Ayer' : `Hace ${d} días`;
  const w = Math.floor(d / 7);
  return w < 5 ? `Hace ${w} semana${w > 1 ? 's' : ''}` : new Date(iso).toLocaleDateString('es-CO');
}

/** Lee el id de mesero de un QR de Propi: propi://m/<id> o https://propi.app/m/<id> */
export function waiterIdFromQr(data: string): string | null {
  const m = data.match(/(?:propi:\/\/|https:\/\/propi\.app\/)m\/([0-9a-f-]{36})/i);
  return m ? m[1] : null;
}

export function waiterQrValue(id: string): string {
  return `https://propi.app/m/${id}`;
}
