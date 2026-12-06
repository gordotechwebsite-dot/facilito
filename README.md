# Facilito

Plataforma de transporte en motocicleta para **Tunja, Paipa, Duitama, Santa Rosa de Viterbo y Sogamoso** (Boyacá, Colombia). Los viajes inician dentro de una ciudad activa (se cobra con la tarifa de esa ciudad) y pueden terminar en cualquier punto del corredor entre ellas.

## Estructura

| Carpeta           | Qué contiene                                                                                  |
| ----------------- | --------------------------------------------------------------------------------------------- |
| `apps/mobile`     | App iPhone (React Native + Expo SDK 58, Expo Router, NativeWind, React Native Maps)           |
| `apps/admin`      | Panel de administración web (Next.js 16 App Router, Tailwind CSS 4, shadcn/ui)                |
| `packages/shared` | Tipos TypeScript (incluye tipos generados de la base de datos), validaciones Zod y constantes |
| `supabase`        | Migraciones SQL, datos de prueba (`seed.sql`) y pruebas de la base de datos (pgTAP)           |

## Requisitos

- Node.js 20.19+ y pnpm 12 (`corepack enable`)
- Docker (para Supabase local) y [Supabase CLI](https://supabase.com/docs/guides/cli)

## Primeros pasos

```bash
pnpm install
pnpm db:start                 # levanta Supabase local y aplica migraciones + seed
cp apps/mobile/.env.example apps/mobile/.env.local
cp apps/admin/.env.example apps/admin/.env.local
pnpm dev:admin                # http://localhost:3000
pnpm dev:mobile               # abre Expo (iOS)
```

## Comandos

| Comando                                       | Para qué                                          |
| --------------------------------------------- | ------------------------------------------------- |
| `pnpm lint` / `pnpm typecheck` / `pnpm build` | Calidad y compilación de todo el monorepo         |
| `pnpm db:reset`                               | Recrea la base local con migraciones y `seed.sql` |
| `supabase test db`                            | Ejecuta las pruebas de RLS y reglas de negocio    |
| `pnpm db:lint`                                | Revisa las funciones SQL                          |
| `pnpm db:types`                               | Regenera `packages/shared/src/database.types.ts`  |

## Base de datos

Tablas: `cities`, `profiles`, `driver_profiles`, `rides`, `wallet_transactions` (todas con RLS).

Reglas clave:

- El perfil se crea solo al registrarse y siempre como pasajero; nadie puede darse rol de admin.
- La ciudad, ubicación y tarifa del viaje las calcula el servidor (base + km + minutos, redondeado a $100).
- Los viajes cambian de estado solo con funciones RPC: `accept_ride`, `update_ride_status`, `complete_ride`, `cancel_ride`.
- El saldo del conductor solo cambia con transacciones de billetera aprobadas. Al finalizar un viaje se descuenta la comisión de la ciudad; sin saldo no puede conectarse.
- Cambiar documentos o datos de la moto devuelve al conductor a revisión.
- Archivos: buckets `avatars` (público), `driver-documents` y `payment-receipts` (privados, carpeta `<user_id>/`).

Usuarios de prueba locales (contraseña `Facilito123!`): `admin@facilito.test`, `pasajero@facilito.test`, `conductor@facilito.test`.

Para crear el primer administrador en producción (SQL Editor de Supabase):

```sql
update public.profiles set role = 'admin' where id = '<uuid-del-usuario>';
```

## App móvil (`apps/mobile`)

Estética oscura tipo Tesla Robotaxi (canvas `#000000`, tarjetas `#121212`, ruta activa `#D4B886`).

- **Pasajero:** cotización con ruta real (Google Routes API), pago en Efectivo/Nequi/Bre-B, viaje en curso con datos del conductor, cambio de destino y calificación.
- **Conductor:** registro con documentos (KYC), "Cuenta en revisión", conectarse/desconectarse según saldo, recarga de créditos con comprobante, viaje entrante con temporizador, navegación externa (Apple Maps / Google Maps / Waze).

Variables en `apps/mobile/.env.local` (ver `.env.example`). `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` necesita Maps SDK for iOS, Routes API, Places API (New) y Geocoding API; restrínjala al bundle id `co.facilito.app`.

En local, el inicio de sesión por celular usa códigos fijos (`123456`) para `3000000002` (pasajero) y `3000000003` (conductor).

Compilar para TestFlight: `cd apps/mobile && npx eas-cli@latest build --platform ios --profile production` y luego `npx eas-cli@latest submit --platform ios`. La clave de Google Maps se configura como variable de entorno de EAS.
