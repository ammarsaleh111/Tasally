const arabicAliases = new Set([
  '/تسالي',
  '/العاب-تسالي',
  '/العاب-ذكاء-يومية',
].map(encodeURI));

export function isArabicRoute(pathname: string) {
  const path = pathname.replace(/\/$/, '');
  return path === '/ar' || path.startsWith('/ar/') ||
    arabicAliases.has(path) || arabicAliases.has(encodeURI(path));
}
