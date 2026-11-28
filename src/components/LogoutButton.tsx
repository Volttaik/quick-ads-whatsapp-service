'use client';

import { useRouter } from 'next/navigation';
import { Button } from '@heroui/react';
import { LogOut } from 'lucide-react';

export default function LogoutButton() {
  const router = useRouter();
  return (
    <Button
      size="sm"
      variant="light"
      startContent={<LogOut className="h-4 w-4" />}
      onPress={async () => {
        await fetch('/api/auth/logout', { method: 'POST' });
        router.push('/login');
        router.refresh();
      }}
    >
      Log out
    </Button>
  );
}
