# Pautas · Plataforma (frontend)

Panel para administrar clientes, asignar anuncios, controlar topes de gasto por cuenta, decidir dónde pautar y generar reportes por cliente.

**Estado:** frontend completo con datos de ejemplo. Lo que captures se guarda solo en tu navegador. El backend se conecta en la segunda etapa (ver `docs/BACKEND.md`).

## Probarlo en tu computadora

Necesitas Node.js 20 o más nuevo.

```bash
npm install
npm run dev
```
Abre http://localhost:3000 → "Entrar como administrador" o "Ver como" un cliente.

## Publicar la demo (opcional)

Súbelo a GitHub e impórtalo en Vercel (no necesita variables todavía).

## Pantallas

| Ruta | Qué hace |
|---|---|
| `/login` | Entrada (demo: sin contraseñas) |
| `/admin` | Inicio: pendientes, inversión por cliente, uso de topes |
| `/admin/clientes` | Alta de clientes, reglas para reconocer sus anuncios, cuentas, usuarios, formato de reporte |
| `/admin/anuncios` | Bandeja de asignación: sin cliente, conflictos, fijar a mano por ID |
| `/admin/cuentas` | Límite diario, comprometido y espacio libre por cuenta |
| `/admin/planificador` | "¿Dónde lo pauto?": recomienda cuenta según topes y costo histórico |
| `/admin/reportes` | Reporte por cliente + editor de formatos |
| `/admin/configuracion` | Marca, convención de nombres, conexiones |
| `/portal` | Lo que ve el cliente: solo su reporte |

## Dónde está cada cosa

- `lib/tipos.ts` → estructura de datos (= esquema de la base de datos)
- `lib/logica.ts` → reglas de asignación, totales y recomendación de cuentas (el backend usará las mismas)
- `lib/store.tsx` → único lugar a cambiar para conectar el backend
- `lib/mock/` → datos de ejemplo
- `components/Reporte.tsx` → el reporte (admin y cliente usan el mismo)
