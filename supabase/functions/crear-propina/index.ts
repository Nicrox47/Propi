// POST /functions/v1/crear-propina
// Crea una propina "pendiente" y devuelve la URL del Web Checkout de Wompi.
// El monto, la referencia y la firma de integridad se calculan AQUÍ (servidor),
// nunca en el teléfono, para que nadie pueda alterar el valor que se cobra.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { corsHeaders, json, requireEnv, sha256Hex } from '../_shared/util.ts';

const MIN_CENTS = 2_000_00; // $2.000 COP
const MAX_CENTS = 2_000_000_00; // $2.000.000 COP

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);

  try {
    const supabaseUrl = requireEnv('SUPABASE_URL');
    const serviceKey = requireEnv('SUPABASE_SERVICE_ROLE_KEY');
    const wompiPublicKey = requireEnv('WOMPI_PUBLIC_KEY');
    const wompiIntegrity = requireEnv('WOMPI_INTEGRITY_SECRET');
    const redirectUrl = requireEnv('WOMPI_REDIRECT_URL'); // p. ej. https://propi.app/pago-listo
    const feePercent = Number(Deno.env.get('PROPI_FEE_PERCENT') ?? '0'); // comisión Propi [POR DEFINIR]

    // 1. ¿Quién paga? (token del usuario que envía la app)
    const admin = createClient(supabaseUrl, serviceKey);
    const jwt = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
    const { data: userData, error: userErr } = await admin.auth.getUser(jwt);
    if (userErr || !userData.user) return json({ error: 'Debes iniciar sesión' }, 401);
    const clientId = userData.user.id;

    // 2. Validar lo que pide
    const body = await req.json().catch(() => ({}));
    const waiterId = String(body.waiter_id ?? '');
    const amountCents = Math.round(Number(body.amount_cents));
    const rating = body.rating == null ? null : Math.round(Number(body.rating));
    const comment = body.comment ? String(body.comment).slice(0, 280) : null;

    if (!Number.isFinite(amountCents) || amountCents < MIN_CENTS || amountCents > MAX_CENTS) {
      return json({ error: 'El monto debe estar entre $2.000 y $2.000.000' }, 400);
    }
    if (rating !== null && (rating < 1 || rating > 5)) return json({ error: 'Calificación inválida' }, 400);
    if (waiterId === clientId) return json({ error: 'No puedes darte propina a ti mismo' }, 400);

    const { data: waiter } = await admin
      .from('waiters')
      .select('id, restaurant_id, payout_account')
      .eq('id', waiterId)
      .maybeSingle();
    if (!waiter) return json({ error: 'Mesero no encontrado' }, 404);

    // 3. Registrar la propina pendiente
    const reference = `propi_${crypto.randomUUID().replaceAll('-', '')}`;
    const feeCents = Math.round((amountCents * feePercent) / 100);

    const { data: tip, error: insErr } = await admin
      .from('tips')
      .insert({
        reference,
        client_id: clientId,
        waiter_id: waiterId,
        restaurant_id: waiter.restaurant_id,
        amount_cents: amountCents,
        fee_cents: feeCents,
        rating,
        comment,
      })
      .select('id')
      .single();
    if (insErr) throw insErr;

    // 4. Firma de integridad de Wompi: SHA256(referencia + monto + moneda + secreto)
    const currency = 'COP';
    const signature = await sha256Hex(`${reference}${amountCents}${currency}${wompiIntegrity}`);

    const params = new URLSearchParams({
      'public-key': wompiPublicKey,
      currency,
      'amount-in-cents': String(amountCents),
      reference,
      'signature:integrity': signature,
      'redirect-url': `${redirectUrl}?tip=${tip.id}`,
    });
    if (userData.user.email) params.set('customer-data:email', userData.user.email);

    return json({
      tip_id: tip.id,
      checkout_url: `https://checkout.wompi.co/p/?${params.toString()}`,
      redirect_url: redirectUrl,
    });
  } catch (e) {
    console.error(e);
    return json({ error: 'No se pudo iniciar el pago' }, 500);
  }
});
