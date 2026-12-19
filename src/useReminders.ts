import { useEffect, useMemo, useState } from 'react';
import { todayIso, type LedgerData } from './lib/ledger';
import { reminders } from './lib/calendar';
export function useReminders(data: LedgerData) {
  const [today, setToday] = useState(todayIso);
  useEffect(() => {
    const refresh = () => setToday(todayIso());
    const timer = setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  return useMemo(() => ({ today, ...reminders(data, today) }), [today, data]);
}
