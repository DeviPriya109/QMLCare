// Every server call the pages use. Queries read and cache; mutations change and then refresh.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Dataset, DatasetOverview, Experiment, ExperimentSummary, Settings, User } from '../types';
import { api, ApiError } from './client';

export const useMe = () =>
  useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      try {
        return await api<User>('/auth/me');
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null; // signed out
        throw error;
      }
    },
    staleTime: Infinity,
  });

export function useSignIn(path: '/auth/login' | '/auth/register') {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { email: string; password: string; fullName?: string }) => api<User>(path, 'POST', body),
    onSuccess: (user) => client.setQueryData(['me'], user),
  });
}

export function useSignOut() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api<void>('/auth/logout', 'POST'),
    onSuccess: () => {
      // Drop the previous user's data so the next person cannot see it.
      client.removeQueries({ predicate: (query) => query.queryKey[0] !== 'me' });
      client.setQueryData(['me'], null);
    },
  });
}

export const useDatasets = () =>
  useQuery({ queryKey: ['datasets'], queryFn: () => api<DatasetOverview[]>('/datasets') });

export const useDataset = (id: string) =>
  useQuery({ queryKey: ['dataset', id], queryFn: () => api<Dataset>(`/datasets/${id}`), staleTime: Infinity });

/** A file from the computer, or the name of an example. */
export function useAddDataset() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (source: File | string) => {
      if (typeof source === 'string') return api<{ id: number }>(`/datasets/examples/${source}`, 'POST');
      const form = new FormData();
      form.append('file', source);
      return api<{ id: number }>('/datasets', 'POST', form);
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ['datasets'] }),
  });
}

export function useDeleteDataset() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/datasets/${id}`, 'DELETE'),
    onSuccess: () => client.invalidateQueries({ queryKey: ['datasets'] }),
  });
}

export const useHistory = (datasetId: string) =>
  useQuery({ queryKey: ['history', datasetId], queryFn: () => api<ExperimentSummary[]>(`/datasets/${datasetId}/experiments`) });

export function useStartExperiment(datasetId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (settings: Settings) => api<{ id: number }>(`/datasets/${datasetId}/experiments`, 'POST', settings),
    onSuccess: () => client.invalidateQueries({ queryKey: ['datasets'] }),
  });
}

/** Asks again every second until all steps are finished. */
export const useExperiment = (id: string) =>
  useQuery({
    queryKey: ['experiment', id],
    queryFn: () => api<Experiment>(`/experiments/${id}`),
    refetchInterval: (query) => (query.state.data && query.state.data.status !== 'DONE' ? 1000 : false),
  });
