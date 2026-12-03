'use client';

import { useRef } from 'react';

/** Abre a Clara na janelinha do canto (o balão), com ou sem um primeiro pedido. */
export const openClara = (message?: string) => window.dispatchEvent(new CustomEvent('clara:open', { detail: { message } }));

/** Link que abre a janelinha; sem JavaScript cai na página inteira do chat. */
export function ClaraLink({ message, className, children }: { message: string; className?: string; children: React.ReactNode }) {
  return <a href={`/admin/chat?q=${encodeURIComponent(message)}`} className={className} onClick={(e) => { e.preventDefault(); openClara(message); }}>{children}</a>;
}

/** Campo "o que você quer criar?": manda o pedido para a janelinha. */
export function ClaraAsk({ placeholder, className }: { placeholder: string; className?: string }) {
  const box = useRef<HTMLInputElement>(null);
  return (
    <form action="/admin/chat" method="get" className={className} onSubmit={(e) => { e.preventDefault(); const v = box.current?.value.trim() ?? ''; openClara(v || undefined); if (box.current) box.current.value = ''; }}>
      <input ref={box} name="q" type="text" maxLength={300} placeholder={placeholder} aria-label="O que você quer criar?" />
      <button className="btn primary">Pedir à Clara</button>
    </form>
  );
}
