import { getCtx } from '@/lib/ctx';
import { currentUser } from '@clerk/nextjs/server';
import { Chat } from './chat';

export const metadata = { title: 'Pauta' };

export default async function ChatPage() {
  const c = (await getCtx())!;
  const user = await currentUser();
  return <Chat brandId={c.brandId} brandName={c.brandName} firstName={user?.firstName ?? ''} hasKey={!!process.env.ANTHROPIC_API_KEY || process.env.AI_MOCK === '1'} />;
}
