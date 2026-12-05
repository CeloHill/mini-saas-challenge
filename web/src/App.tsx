import { useEffect, useState } from 'react';

type ApiStatus = 'checking' | 'online' | 'offline';

const STATUS_LABEL: Record<ApiStatus, string> = {
  checking: 'verificando...',
  online: 'online',
  offline: 'fora do ar',
};

export function App() {
  const [apiStatus, setApiStatus] = useState<ApiStatus>('checking');

  useEffect(() => {
    fetch('/api/health')
      .then((response) => setApiStatus(response.ok ? 'online' : 'offline'))
      .catch(() => setApiStatus('offline'));
  }, []);

  return (
    <main>
      <h1>Mini SaaS</h1>
      <p>API: {STATUS_LABEL[apiStatus]}</p>
    </main>
  );
}
