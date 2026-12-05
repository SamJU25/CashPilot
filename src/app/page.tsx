import { cookies } from 'next/headers';
import { LandingPage } from '@/components/landing/landing-page';
import { HomeClient } from '@/components/home-client';

export default async function HomePage() {
  const cookieStore = await cookies();
  const hasSessionCookie =
    cookieStore.has('cp_access') ||
    cookieStore.has('cp_refresh') ||
    cookieStore.has('cp_csrf');

  if (!hasSessionCookie) {
    return <LandingPage />;
  }

  return <HomeClient />;
}
