import { notFound } from 'next/navigation';
import { getCtx } from '@/lib/ctx';
import { emailStatus } from '@/lib/email';
import { EmailSettings } from './email-settings';

export const metadata = { title: 'Administração' };

/** Área do super-admin: configurações que valem para a plataforma inteira (não para uma marca). */
export default async function PlataformaPage() {
  const c = await getCtx();
  if (!c?.isPlatformAdmin) notFound();
  const status = await emailStatus();
  return (
    <div className="page plataforma">
      <div className="page-head"><div><h1>Administração</h1><p>Configurações da plataforma inteira. Só o super-admin vê esta área.</p></div></div>
      <EmailSettings status={status} />
    </div>
  );
}
