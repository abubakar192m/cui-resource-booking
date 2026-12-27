// Stands in for next-auth/react in Jest (next-auth is ESM-only).
export const signIn = jest.fn();
export const signOut = jest.fn();
export const getSession = jest.fn(async () => null);
export const useSession = jest.fn(() => ({ data: null, status: 'unauthenticated' }));
export function SessionProvider({ children }: { children: React.ReactNode }) {
  return children;
}
