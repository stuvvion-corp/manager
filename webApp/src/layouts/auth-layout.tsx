import type { ReactNode } from 'react';
import AuthSplitLayout from '@/layouts/auth/auth-split-layout';

export default function AuthLayout({ tab, title, description, children }: { tab?: 'login' | 'register'; title: string; description: string; children: ReactNode }) {
  return (
    <AuthSplitLayout tab={tab} title={title} description={description}>
      {children}
    </AuthSplitLayout>
  );
}
