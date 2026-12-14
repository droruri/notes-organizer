import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useEffect, useState } from 'react';
import { BrowserRouter } from 'react-router';
import { AuthGate } from './features/auth/AuthGate';
import { Screens } from './features/shell/Screens';
import { AuthProvider } from './features/auth/AuthProvider';
import { Shell } from './features/shell/Shell';
import { watchNotesSync } from './features/offline/syncStatus';
import { reportResult } from './features/offline/useOnline';
import { useRefetchOnReconnect } from './features/offline/useRefetchOnReconnect';
import { ApiNetworkError } from './lib/api';
import { CACHE_MAX_AGE, persister, shouldDehydrateQuery } from './lib/queryPersist';

export function App() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        // A request with no HTTP answer means the API is unreachable: go offline now, not after
        // retries. Any answer, success or error status, ends the offline window.
        queryCache: new QueryCache({ onSuccess: () => reportResult(), onError: reportResult }),
        mutationCache: new MutationCache({
          onSuccess: () => reportResult(),
          onError: reportResult,
        }),
        defaultOptions: {
          queries: {
            gcTime: CACHE_MAX_AGE,
            retry: (count, err) => !(err instanceof ApiNetworkError) && count < 3,
          },
        },
      }),
  );
  useRefetchOnReconnect(queryClient);
  useEffect(() => watchNotesSync(queryClient), [queryClient]);
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        maxAge: CACHE_MAX_AGE,
        dehydrateOptions: { shouldDehydrateQuery },
      }}
    >
      <BrowserRouter>
        <AuthProvider>
          <Shell>
            <AuthGate>
              <Screens />
            </AuthGate>
          </Shell>
        </AuthProvider>
      </BrowserRouter>
    </PersistQueryClientProvider>
  );
}
