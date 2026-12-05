import { auth } from '@/lib/auth';
import { headers } from 'next/headers';

// Returns the signed-in user's id, or null.
export async function getUserId(): Promise<string | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user?.id ?? null;
}
