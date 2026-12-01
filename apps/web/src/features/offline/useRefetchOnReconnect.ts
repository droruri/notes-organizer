import { focusManager, type QueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useOnline } from './useOnline';

/** When the offline window ends and the app is visible, retry the active queries that failed. */
export function useRefetchOnReconnect(queryClient: QueryClient) {
  const online = useOnline();
  const wasOnline = useRef(online);
  useEffect(() => {
    const reconnected = online && !wasOnline.current;
    wasOnline.current = online;
    if (!reconnected || !focusManager.isFocused()) return;
    void queryClient.refetchQueries({
      type: 'active',
      predicate: (q) => q.state.status === 'error',
    });
  }, [online, queryClient]);
}
