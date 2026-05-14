import { useEffect, useState } from 'react';
import type { TransportState } from '@apm/shared';
import { connectivity } from '@/services/connectivity';

export function useTransportState(): TransportState {
  const [state, setState] = useState<TransportState>(connectivity.current().transportState);
  useEffect(() => {
    return connectivity.subscribe((s) => setState(s.transportState));
  }, []);
  return state;
}
