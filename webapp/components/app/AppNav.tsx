'use client';

// App navigation, ported from prototype/js/demo/shell.js: the sidebar list on desktop and the bottom
// tab bar on phones. Client-side only to mark the current page.

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from '@/components/ui/Icon';

const NAV = [
  { href: '/app', label: 'Dashboard', icon: 'i-grid' },
  { href: '/app/agents', label: 'Agents', icon: 'i-bot' },
  { href: '/app/tests', label: 'Tests', icon: 'i-list' },
  { href: '/app/settings', label: 'Settings', icon: 'i-settings' },
];

function useIsCurrent() {
  const path = usePathname().replace(/\/$/, '') || '/';
  return (href: string) => (href === '/app' ? path === '/app' : path === href || path.startsWith(`${href}/`));
}

export function SideNav() {
  const isCurrent = useIsCurrent();
  return (
    <nav className="shell-nav" aria-label="App pages">
      {NAV.map((item) => (
        <Link key={item.href} href={item.href} aria-current={isCurrent(item.href) ? 'page' : undefined}><Icon name={item.icon} />{item.label}</Link>
      ))}
    </nav>
  );
}

export function TabBar() {
  const isCurrent = useIsCurrent();
  const items = [NAV[0], NAV[1], { href: '/app/new-test', label: 'New test', icon: 'i-plus', extra: 'shell-tab-new' }, NAV[2], NAV[3]];
  return (
    <nav className="shell-tabs" aria-label="App pages">
      {items.map((item) => (
        <Link key={item.href} className={'extra' in item ? item.extra : undefined} href={item.href} aria-current={isCurrent(item.href) ? 'page' : undefined}>
          <Icon name={item.icon} />{item.label}
        </Link>
      ))}
    </nav>
  );
}
