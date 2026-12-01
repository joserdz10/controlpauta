import type { Metadata } from 'next';
import './globals.css';
import { ProveedorDatos } from '@/lib/store';

export const metadata: Metadata = {
  title: 'Pautas · Plataforma',
  description: 'Clientes, cuentas, topes y reportes de Meta Ads.',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-MX">
      <body>
        <ProveedorDatos>{children}</ProveedorDatos>
      </body>
    </html>
  );
}
