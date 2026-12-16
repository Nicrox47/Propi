# Propi

**Tu propina, directo a quien te atendió.**
App móvil (Android y iPhone) donde los clientes encuentran a su mesero, lo califican y le envían la propina. Los pagos se hacen con Wompi.

| Parte | Tecnología |
|---|---|
| App (Android + iOS, un solo código) | React Native + Expo (SDK 58), Expo Router |
| Usuarios, base de datos, tiempo real | Supabase (Postgres + Auth + Realtime) |
| Pagos | Wompi (Web Checkout: tarjeta, Nequi, PSE, Bancolombia) |
| Mapa | react-native-maps (vista satelital) |

---

## Cómo funciona

**Cliente**
1. Entra con Google o con su correo (le llega un código de 6 dígitos, sin contraseña).
2. Ve en el mapa satelital a los meseros **en turno** cerca de él, moviéndose en tiempo real. También puede escanear el QR de su mesero.
3. Abre el perfil del mesero: calificación, número de propinas y reseñas.
4. Elige el monto, califica de 1 a 5 estrellas y deja un mensaje opcional.
5. Paga en el checkout de Wompi dentro de la app.
6. Ve la confirmación en cuanto Wompi aprueba el pago.

**Mesero**
1. Crea su perfil, elige su restaurante y dice a dónde le llega la plata (Nequi, Daviplata o banco).
2. Activa "En turno" para aparecer en el mapa.
3. Ve sus propinas al instante, su saldo y su QR personal (`propi.app/m/<id>`), y puede pedir un retiro.

**Privacidad de ubicación (regla del servidor, no solo de la app)**
- El mesero solo aparece en el mapa si está **en turno** y **dentro del radio de su restaurante**: 120 m por defecto, ajustable por restaurante.
- Si sale del restaurante, el servidor lo saca del mapa automáticamente.
- Al salir de turno, su ubicación se **borra**. Nunca se guarda un historial de dónde estuvo.

---

## Estructura

```
src/app/                    Pantallas (cada archivo es una ruta)
  (auth)/bienvenida.tsx     Registro con Google o correo
  (auth)/correo.tsx         Código por correo
  rol.tsx                   ¿Cliente o mesero?
  (cliente)/mapa.tsx        Mapa satelital en tiempo real
  (cliente)/m/[id].tsx      Perfil y reseñas del mesero
  (cliente)/propina/[id].tsx Monto, estrellas y mensaje
  (cliente)/pago.tsx        Checkout de Wompi
  (cliente)/listo/[tipId].tsx Confirmación del pago
  (cliente)/escanear.tsx    Lector de QR
  (mesero)/inicio.tsx       Turno, ganancias, QR, retiros
  (mesero)/configurar.tsx   Perfil, restaurante y cuenta de pago
src/lib/                    Supabase, sesión, colores, utilidades, turno
src/components/ui.tsx       Botones, avatar, estrellas, íconos
supabase/migrations/        Base de datos + reglas de seguridad
supabase/functions/
  crear-propina/            Crea la propina y firma el pago de Wompi
  wompi-webhook/            Recibe la confirmación de Wompi (fuente de verdad)
```

---

## Puesta en marcha (paso a paso)

### 1. Supabase (base de datos y usuarios)
1. Crea una cuenta y un proyecto en https://supabase.com. Elige la región más cercana (São Paulo).
2. Instala la herramienta de Supabase en tu computador y vincula el proyecto:
   ```bash
   npx supabase login
   ```
   ```bash
   npx supabase link --project-ref TU_PROJECT_REF
   ```
3. Crea las tablas y las reglas:
   ```bash
   npx supabase db push
   ```
4. **Correo:** en *Authentication → Email Templates → Magic Link*, cambia el texto para que incluya el código: `Tu código de Propi es {{ .Token }}`.
5. **Google:**
   - En Google Cloud Console crea un "OAuth client ID" de tipo *Web application*, con la URL de retorno que te muestra Supabase en *Authentication → Providers → Google*.
   - Pega el Client ID y el Secret en Supabase y activa el proveedor.
   - En *Authentication → URL Configuration → Redirect URLs* agrega `propi://auth`.
6. **Limpieza automática de turnos** (por si alguien cierra la app sin salir de turno). En *Database → Extensions* activa `pg_cron` y luego ejecuta en el SQL Editor:
   ```sql
   select cron.schedule('limpiar-turnos', '*/5 * * * *', 'select public.cleanup_stale_shifts()');
   ```

### 2. Wompi (pagos)
1. Crea tu cuenta de comercio en https://comercios.wompi.co. Empieza en modo **Pruebas (sandbox)**.
2. En *Desarrolladores* copia tres datos: la llave pública, el secreto de **integridad** y el secreto de **eventos**.
3. Copia `supabase/.env.example` como `supabase/.env`, llena esos valores y súbelos:
   ```bash
   npx supabase secrets set --env-file supabase/.env
   ```
4. Despliega las dos funciones:
   ```bash
   npx supabase functions deploy crear-propina
   ```
   ```bash
   npx supabase functions deploy wompi-webhook --no-verify-jwt
   ```
5. En Wompi → *Desarrolladores → URL de eventos* pon:
   `https://TU_PROJECT_REF.supabase.co/functions/v1/wompi-webhook`

> En modo pruebas, Wompi tiene tarjetas y números de Nequi de prueba que aprueban o rechazan el pago. Con eso pruebas todo el flujo sin mover plata real.

### 3. Google Maps (mapa satelital)
En Google Cloud Console activa **Maps SDK for Android** y **Maps SDK for iOS**, crea una llave para cada uno y ponlas en `.env`.

### 4. Correr la app
```bash
cp .env.example .env
```
Llena `.env` con los datos de Supabase y Google Maps. Luego:
```bash
npm install
```
La app usa mapa, cámara e inicio de sesión con Google, así que necesitas un **build de desarrollo** en lugar de Expo Go. Se hace en la nube, sin instalar Android Studio ni Xcode:
```bash
npx eas-cli@latest build --profile development --platform android
```
Instala el archivo que te genera en tu celular y después arranca el servidor de desarrollo:
```bash
npx expo start --dev-client
```

### 5. Publicar en Play Store y App Store
- Necesitas una cuenta de **Google Play Console** (pago único de USD 25) y una de **Apple Developer** (USD 99 al año).
- Compila y envía la app:
  ```bash
  npx eas-cli@latest build --profile production --platform all
  ```
  ```bash
  npx eas-cli@latest submit --platform all
  ```
- Las tiendas exigen una **política de privacidad** pública. Debe explicar el uso de la ubicación del mesero tal como funciona aquí: solo en turno, solo dentro del restaurante y sin historial.

---

## Comprobado
- `npx tsc --noEmit`: la app compila sin errores de tipos.
- `npx expo export --platform android`: la app se empaqueta completa.
- `deno check`: las dos funciones de pago compilan.
- La migración corrió en un Postgres de prueba. Se probaron:
  - la creación del perfil al registrarse;
  - que el mesero no aparece si está a 1 km del restaurante y sí aparece a 50 m;
  - que el cliente lo ve en el mapa;
  - que desaparece al salir de turno;
  - las estadísticas y reseñas públicas;
  - el saldo, y que no se puede retirar más de lo que hay;
  - que un mesero no puede marcarse a sí mismo como "verificado".
- La firma de integridad de Wompi coincide con el ejemplo de su documentación.

**Falta probar con cuentas reales:** el inicio de sesión con Google, un pago completo en el sandbox de Wompi con su webhook, y la app en un celular físico.

---

## Pendiente (próximas versiones)
1. **Pago de los retiros al mesero.** Hoy el retiro queda registrado (tabla `withdrawals`) y el pago a su Nequi o banco se hace **a mano** desde el panel. Después se puede automatizar con un servicio de dispersión de pagos (preguntar a Wompi por esa opción).
2. **Aspecto legal y contable.** Con este diseño, el dinero entra a la cuenta de comercio de Propi y luego se les paga a los meseros. Antes de salir con plata real, revísalo con un contador o abogado: facturación, retenciones e impuestos (DIAN), y si hace falta algún permiso por manejar dinero de terceros.
3. **Notificaciones push** cuando llega una propina (Expo Notifications).
4. **Ubicación en segundo plano.** Hoy el mesero aparece en el mapa mientras tiene la app abierta. Con el teléfono bloqueado desaparece a los 3 minutos, pero su QR sigue funcionando.
5. **Verificación de identidad** de meseros (cédula y selfie). Hoy se marca "verificado" a mano desde el panel de Supabase.
6. **Foto de perfil propia.** Hoy se usa la de Google o las iniciales.
7. **Comisión de Propi.** Se configura con `PROPI_FEE_PERCENT`; hoy está en 0 %.
