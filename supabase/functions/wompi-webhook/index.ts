// POST /functions/v1/wompi-webhook
// Wompi llama a esta URL cada vez que una transacción cambia de estado.
// Es la ÚNICA fuente de verdad para marcar una propina como pagada.
// Configúrala en el panel de Wompi → Desarrolladores → "URL de eventos".
// Despliégala con --no-verify-jwt (Wompi no envía token de Supabase).
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { notifyUser, pesos } from '../_shared/push.ts';
import { json, requireEnv, safeEqual, sha256Hex } from '../_shared/util.ts';

type WompiEvent = {
  event: string;
  data: { transaction?: Record<string, unknown> };
  signature: { properties: string[]; checksum: string };
  timestamp: number;
};

const STATUS: Record<string, string> = {
  APPROVED: 'aprobada',
  DECLINED: 'rechazada',
  VOIDED: 'anulada',
  ERROR: 'error',
};

function getPath(obj: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, key) => (acc as Record<string, unknown> | undefined)?.[key], obj);
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);

  let ev: WompiEvent;
  try {
    ev = await req.json();
  } catch {
    return json({ error: 'JSON inválido' }, 400);
  }

  // 1. Verificar que el evento sí viene de Wompi:
  //    SHA256( valores de signature.properties concatenados + timestamp + secreto de eventos )
  const eventsSecret = requireEnv('WOMPI_EVENTS_SECRET');
  const values = (ev.signature?.properties ?? []).map((p) => String(getPath(ev.data, p) ?? '')).join('');
  const expected = await sha256Hex(`${values}${ev.timestamp}${eventsSecret}`);
  if (!ev.signature?.checksum || !safeEqual(expected, ev.signature.checksum.toLowerCase())) {
    console.warn('Firma de evento inválida');
    return json({ error: 'Firma inválida' }, 401);
  }

  if (ev.event !== 'transaction.updated' || !ev.data.transaction) return json({ ok: true, ignored: true });

  const tx = ev.data.transaction;
  const reference = String(tx.reference ?? '');
  const status = STATUS[String(tx.status)];
  if (!reference.startsWith('propi_') || !status) return json({ ok: true, ignored: true });

  const admin = createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'));

  // 2. El monto cobrado debe coincidir con el que registramos
  const { data: tip } = await admin
    .from('tips')
    .select('id, amount_cents, net_cents, status, waiter_id, client_id, comment')
    .eq('reference', reference)
    .maybeSingle();
  if (!tip) return json({ ok: true, unknown_reference: true });
  if (Number(tx.amount_in_cents) !== Number(tip.amount_cents)) {
    console.error('Monto no coincide', reference);
    await admin.from('tips').update({ status: 'error' }).eq('id', tip.id);
    return json({ ok: true });
  }

  // 3. Una propina aprobada no vuelve atrás (eventos repetidos o fuera de orden)
  if (tip.status === 'aprobada' && status !== 'anulada') return json({ ok: true, already: true });

  await admin
    .from('tips')
    .update({
      status,
      wompi_tx_id: String(tx.id ?? ''),
      payment_method: String(tx.payment_method_type ?? ''),
      paid_at: status === 'aprobada' ? new Date().toISOString() : null,
    })
    .eq('id', tip.id);

  // 4. Avisar al mesero apenas le llega la plata
  if (status === 'aprobada') {
    const { data: client } = await admin.from('profiles').select('full_name').eq('id', tip.client_id).maybeSingle();
    const who = (client?.full_name ?? '').trim().split(/\s+/)[0] || 'Un cliente';
    await notifyUser(admin, tip.waiter_id, {
      title: `¡Recibiste ${pesos(tip.net_cents)}! 🎉`,
      body: tip.comment ? `${who}: “${tip.comment}”` : `${who} te dejó una propina.`,
      data: { url: '/inicio' },
    });
  }

  return json({ ok: true });
});
