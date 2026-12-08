import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, ApiError, getUserId, isAdmin } from '@/services/api';

export const useCurrentUser = () => {
  const userId = getUserId();
  return useQuery({
    queryKey: ['me', userId],
    queryFn: api.me,
    enabled: !!userId,
  });
};

export const useUsers = (enabled = true) =>
  useQuery({
    queryKey: ['users', isAdmin() ? 'all' : getUserId()],
    queryFn: async () => {
      if (isAdmin()) return api.users();
      const me = await api.me();
      return me ? [me] : [];
    },
    enabled,
  });

export const useAccounts = () =>
  useQuery({
    queryKey: ['accounts', isAdmin() ? 'all' : getUserId()],
    queryFn: async () => {
      if (isAdmin()) return api.accounts();
      const userId = getUserId();
      if (!userId) return [];
      try {
        const account = await api.accountByUser(userId);
        return account ? [account] : [];
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return [];
        throw error;
      }
    },
  });
// Consultas sob demanda não alteram dados nem invalidam as outras telas.
export function useLookup<T>(fn: (input: T) => Promise<unknown>) {
  return useMutation({
    mutationFn: fn,
    retry: false,
    onError: (error: Error) => toast.error(error.message, { duration: 8000 }),
  });
}
export function useAction<T, TResult>(
  fn: (input: T) => Promise<TResult>,
  onSuccess?: (result: TResult) => void,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (result) => {
      onSuccess?.(result);
      await client.invalidateQueries();
      toast.success('Operação realizada com sucesso.');
    },
    onError: (error: Error) => toast.error(error.message, { duration: 8000 }),
  });
}
