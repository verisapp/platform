'use client';

// Shows a short "saved" message once, then removes the ?saved=1 flag from the address so a reload
// or a shared link doesn't show it again. Ported from the prototype's toast().

import { useEffect, useState } from 'react';
import { Icon } from '@/components/ui/Icon';

const VISIBLE_MS = 2600;

export function SavedToast({ message }: { message: string }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete('saved');
    url.searchParams.delete('deleted');
    window.history.replaceState(window.history.state, '', url);
    const timer = window.setTimeout(() => setVisible(false), VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) return null;
  return <div className="ui-toast" role="status"><Icon name="i-check" /><span>{message}</span></div>;
}
