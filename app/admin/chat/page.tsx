import { getCtx } from '@/lib/ctx';
import { currentUser } from '@clerk/nextjs/server';
import { Chat } from './chat';

export const metadata = { title: 'Chat' };

export default async function ChatPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = String((await searchParams).q ?? '').trim().slice(0, 300);
  const c = (await getCtx())!;
  const user = await currentUser();
  return <Chat brandId={c.brandId} brandName={c.brandName} firstName={user?.firstName ?? ''} initialMessage={q} hasKey={!!process.env.ANTHROPIC_API_KEY || process.env.AI_MOCK === '1'} />;
}
