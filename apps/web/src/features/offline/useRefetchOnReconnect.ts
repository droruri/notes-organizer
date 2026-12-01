import { focusManager, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useOnline } from './useOnline';

/** When the offline window ends and the app is visible, retry the active queries that failed. */
export function useRefetchOnReconnect(queryClient: QueryClient) {
  const online = useOnline();
  useEffect(() => {
    if (!online || !focusManager.isFocused()) return;
    void queryClient.refetchQueries({
      type: 'active',
      predicate: (q) => q.state.status === 'error',
    });
  }, [online, queryClient]);
}
