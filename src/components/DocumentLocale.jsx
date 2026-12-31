'use client';

import { useLayoutEffect } from 'react';
import { usePathname } from 'next/navigation';
import { isArabicRoute } from '@/lib/routeLocale';

export default function DocumentLocale() {
  const pathname = usePathname();

  useLayoutEffect(() => {
    if (!pathname) return;
    const arabic = isArabicRoute(pathname);
    document.documentElement.lang = arabic ? 'ar' : 'en';
    document.documentElement.dir = arabic ? 'rtl' : 'ltr';
  }, [pathname]);

  return null;
}
