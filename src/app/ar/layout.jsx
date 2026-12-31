export const metadata = { manifest: '/manifest-ar.webmanifest' };

export default function ArabicLayout({ children }) {
  return <div lang="ar" dir="rtl">{children}</div>;
}
