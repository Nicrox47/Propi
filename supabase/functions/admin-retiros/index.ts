// Administración de retiros de meseros (solo para el dueño de Propi).
// Protegida con la llave ADMIN_KEY (secreto de Supabase), enviada en el encabezado x-admin-key.
//
//   GET  /functions/v1/admin-retiros               → retiros pendientes (JSON)
//   GET  /functions/v1/admin-retiros?formato=csv   → los mismos, en CSV para pagos masivos del banco
//   POST /functions/v1/admin-retiros  {"ids":[...], "accion":"pagado"|"rechazado", "nota":"..."}
//
// Al marcar "pagado" o "rechazado", el mesero recibe una notificación.
// Un retiro rechazado devuelve el dinero a su saldo automáticamente.
// Despliégala con --no-verify-jwt (la seguridad es ADMIN_KEY).
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { notifyUser, pesos } from '../_shared/push.ts';
import { corsHeaders, json, requireEnv, safeEqual } from '../_shared/util.ts';

const METHOD_LABEL: Record<string, string> = {
  nequi: 'Nequi',
  daviplata: 'Daviplata',
  bancolombia: 'Bancolombia',
  otro_banco: 'Otro banco',
};

function csvCell(v: unknown): string {
  let s = String(v ?? '');
  if (/^[=+\-@]/.test(s)) s = `'${s}`; // evita fórmulas al abrirlo en Excel
  return `"${s.replaceAll('"', '""')}"`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const adminKey = requireEnv('ADMIN_KEY');
  const given = req.headers.get('x-admin-key') ?? '';
  if (adminKey.length < 24 || !safeEqual(given, adminKey)) return json({ error: 'No autorizado' }, 401);

  const admin = createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'));

  if (req.method === 'GET') {
    const { data, error } = await admin
      .from('withdrawals')
      .select('id, waiter_id, amount_cents, payout_method, payout_account, created_at, waiters(handle, profiles(full_name))')
      .eq('status', 'solicitado')
      .order('created_at', { ascending: true });
    if (error) return json({ error: error.message }, 500);

    type Row = {
      id: string;
      waiter_id: string;
      amount_cents: number;
      payout_method: string | null;
      payout_account: string | null;
      created_at: string;
      waiters: { handle: string; profiles: { full_name: string } | null } | null;
    };
    const rows = ((data ?? []) as unknown as Row[]).map((r) => ({
      id: r.id,
      mesero: r.waiters?.profiles?.full_name ?? '',
      usuario: r.waiters?.handle ?? '',
      metodo: METHOD_LABEL[r.payout_method ?? ''] ?? r.payout_method,
      cuenta: r.payout_account,
      valor_pesos: Math.round(r.amount_cents / 100),
      valor: pesos(r.amount_cents),
      solicitado: r.created_at,
    }));

    if (new URL(req.url).searchParams.get('formato') === 'csv') {
      const header = ['id', 'mesero', 'usuario', 'metodo', 'cuenta', 'valor_pesos', 'solicitado'];
      const lines = [header.join(','), ...rows.map((r) => header.map((h) => csvCell(r[h as keyof typeof r])).join(','))];
      return new Response('\uFEFF' + lines.join('\n'), {
        headers: { ...corsHeaders, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="retiros.csv"' },
      });
    }
    const total = rows.reduce((s, r) => s + r.valor_pesos, 0);
    return json({ pendientes: rows.length, total: pesos(total * 100), retiros: rows });
  }

  if (req.method === 'POST') {
    const body = await req.json().catch(() => ({}));
    const ids: string[] = Array.isArray(body.ids) ? body.ids.map(String) : [];
    const accion = String(body.accion ?? '');
    const nota = body.nota ? String(body.nota).slice(0, 200) : null;
    if (ids.length === 0 || !['pagado', 'rechazado'].includes(accion)) {
      return json({ error: 'Envía "ids" y "accion" (pagado o rechazado)' }, 400);
    }

    // Solo cambia los que siguen "solicitado" (así no se paga dos veces)
    const { data: updated, error } = await admin
      .from('withdrawals')
      .update({ status: accion, processed_at: new Date().toISOString(), note: nota })
      .in('id', ids)
      .eq('status', 'solicitado')
      .select('id, waiter_id, amount_cents, payout_method');
    if (error) return json({ error: error.message }, 500);

    for (const w of updated ?? []) {
      await notifyUser(admin, w.waiter_id, {
        title: accion === 'pagado' ? '¡Tu retiro fue enviado! 💸' : 'Tu retiro no se pudo enviar',
        body:
          accion === 'pagado'
            ? `${pesos(w.amount_cents)} ya van camino a tu ${METHOD_LABEL[w.payout_method ?? ''] ?? 'cuenta'}.`
            : `Devolvimos ${pesos(w.amount_cents)} a tu saldo. ${nota ?? 'Revisa los datos de tu cuenta.'}`,
        data: { url: '/inicio' },
      });
    }
    return json({ actualizados: (updated ?? []).length, ignorados: ids.length - (updated ?? []).length });
  }

  return json({ error: 'Método no permitido' }, 405);
});
