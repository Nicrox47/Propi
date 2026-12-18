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
3. Recibe una **notificación** cada vez que le llega una propina ("¡Recibiste $10.000! 🎉").
4. Ve su saldo y su QR personal (`propi.app/m/<id>`), pide retiros y ve su estado en tiempo real.

**Privacidad de ubicación (regla del servidor, no solo de la app)**
- El mesero solo aparece en el mapa si está **en turno** y **dentro del radio de su restaurante**: 120 m por defecto, ajustable por restaurante.
- Si sale del restaurante, el servidor lo saca del mapa automáticamente.
- Al salir de turno, su ubicación se **borra**. Nunca se guarda un historial de dónde estuvo.
- Con permiso de ubicación "Siempre", sigue en el mapa **aunque bloquee el celular**. En Android verá una notificación fija "Propi · En turno" y en iOS el indicador azul de ubicación. Sin ese permiso, solo aparece mientras tiene la app abierta.
- Si el celular pierde señal, sale del mapa a los 10 minutos y su ubicación se borra a los 15.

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
  wompi-webhook/            Recibe la confirmación de Wompi y avisa al mesero
  admin-retiros/            Lista, exporta y marca los retiros (solo administrador)
scripts/
  configurar.sh             Deja listo el servidor con un solo comando
  retiros.sh                Ver, exportar y pagar retiros
```

---

## Puesta en marcha (paso a paso)

> **Atajo:** después de crear tus cuentas (pasos 1.1, 2.1 y 2.2), corre
> ```bash
> bash scripts/configurar.sh
> ```
> Hace por ti los pasos 1.2, 1.3, 2.3, 2.4 y la llave de administración, y al final te dice qué falta hacer a mano en cada página web.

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

### 2b. Notificaciones push
1. Crea una cuenta gratis en https://expo.dev y ejecuta:
   ```bash
   npx eas-cli@latest init
   ```
   Copia el *project ID* que te muestra en `.env`, como `EAS_PROJECT_ID`.
2. **Android:** Expo necesita una cuenta de Firebase para enviar notificaciones (es gratis). Crea un proyecto en Firebase, descarga la llave de servicio ("FCM V1") y súbela con:
   ```bash
   npx eas-cli@latest credentials
   ```
   Ahí eliges Android → Push Notifications.
3. **iOS:** EAS crea la llave de notificaciones automáticamente la primera vez que compilas para iPhone con tu cuenta de Apple Developer.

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
- **Ubicación en segundo plano:** Google Play pide llenar una declaración y subir un video corto que muestre por qué la app usa la ubicación con el celular bloqueado. El video debe mostrar al mesero activando "En turno" y la notificación fija. Apple revisa que el texto del permiso explique el uso real; el de esta app ya lo hace.

---

## Retiros de los meseros (cómo pagarlos)
El mesero pide el retiro desde la app (mínimo $10.000). Queda guardado con la cuenta Nequi, Daviplata o bancaria que tenía en ese momento, y el saldo se descuenta al instante.

Tú lo procesas así:
1. Mira los pendientes:
   ```bash
   bash scripts/retiros.sh
   ```
2. Descarga el archivo para pagarlos todos juntos:
   ```bash
   bash scripts/retiros.sh csv
   ```
   Con `retiros.csv` haces el pago masivo desde tu banco o tu cuenta empresarial de Nequi.
3. Márcalos como pagados. Al mesero le llega la notificación "¡Tu retiro fue enviado!":
   ```bash
   bash scripts/retiros.sh pagar ID1 ID2
   ```
4. Si una cuenta está mal, recházalo. El dinero vuelve a su saldo y le llega el motivo:
   ```bash
   bash scripts/retiros.sh rechazar ID "El número de Nequi no existe"
   ```

**Hacerlo 100 % automático:** Wompi ofrece pagos a terceros, pero no pude leer su documentación desde aquí para confirmar cómo funciona. Cuando Wompi te habilite ese servicio y te dé su documentación, el único cambio es que `admin-retiros` llame a esa API en el paso 3, en lugar de que tú hagas el pago a mano.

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

- **v2:**
  - La migración corrió encima de la inicial.
  - Un celular que cambia de cuenta pasa sus notificaciones a la cuenta nueva.
  - No se puede retirar sin cuenta registrada ni menos de $10.000.
  - El retiro guarda la cuenta que el mesero tenía al pedirlo.
  - Un retiro rechazado devuelve el saldo.
  - El mesero quieto 6 minutos sigue visible, sin señal 11 minutos ya no aparece y a los 15 se borra su ubicación.
- Los permisos de Android e iOS (ubicación "Siempre", servicio en primer plano, notificaciones) quedaron bien configurados.
- `configurar.sh` y `retiros.sh` tienen la sintaxis correcta, y el guardado de secretos se probó aparte.

**Falta probar con cuentas reales:**
- el inicio de sesión con Google;
- un pago completo en el sandbox de Wompi con su webhook;
- que la notificación llegue a un celular;
- el turno con el celular bloqueado;
- la app en un celular físico.

---

## Pendiente (próximas versiones)
1. **Retiros 100 % automáticos** con la API de pagos a terceros de Wompi (ver "Retiros de los meseros").
2. **Aspecto legal y contable.** Con este diseño, el dinero entra a la cuenta de comercio de Propi y luego se les paga a los meseros. Antes de salir con plata real, revísalo con un contador o abogado: facturación, retenciones e impuestos (DIAN), y si hace falta algún permiso por manejar dinero de terceros.
3. **Verificación de identidad** de meseros (cédula y selfie). Hoy se marca "verificado" a mano desde el panel de Supabase.
4. **Foto de perfil propia.** Hoy se usa la de Google o las iniciales.
5. **Comisión de Propi.** Se configura con `PROPI_FEE_PERCENT`; hoy está en 0 %.
