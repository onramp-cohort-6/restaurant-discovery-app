import type { Metadata } from 'next';
import { AuthShell } from '@/components/auth/auth-shell';
import { SignUpForm } from '@/components/auth/sign-up-form';
import { SITE_NAME } from '@/components/discover/site-logo';

export const metadata: Metadata = {
  title: 'Create account',
};

export default function SignUpPage() {
  return (
    <AuthShell active="/sign-up" title={`Join ${SITE_NAME}`}>
      <SignUpForm />
    </AuthShell>
  );
}
