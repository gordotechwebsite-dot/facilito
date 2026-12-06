# Facilito

Plataforma de transporte urbano en motocicleta para **Tunja, Duitama y Sogamoso** (Boyacá, Colombia).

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
