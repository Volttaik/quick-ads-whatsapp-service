'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { toast } from 'sonner';
import { Button, Input } from '@heroui/react';
import AuthShell from '@/components/AuthShell';
import Rocket from '@/components/Rocket';

const schema = z.object({
  name: z.string().min(2, 'Enter your name'),
  email: z.string().email('Enter a valid email'),
  phone: z.string().min(10, 'Enter your WhatsApp number'),
  password: z.string().min(8, 'At least 8 characters'),
});
type Form = z.infer<typeof schema>;

export default function WorkerRegister() {
  const router = useRouter();
  const [form, setForm] = useState<Form>({ name: '', email: '', phone: '', password: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const update = (key: keyof Form, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setError('');
    if (errors[key]) {
      const field = schema.shape[key];
      if (field.safeParse(value).success) {
        setErrors((current) => {
          const next = { ...current };
          delete next[key];
          return next;
        });
      }
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message])));
      return;
    }
    setBusy(true);
    try {
      const response = await fetch('/api/auth/worker-register', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      const data = (await response.json()) as { error?: string; redirect?: string };
      if (!response.ok) throw new Error(data.error || 'Could not create your worker account.');
      toast.success('Worker account created');
      router.push(data.redirect || '/worker');
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not create your worker account.');
    } finally {
      setBusy(false);
    }
  };

  const field = (key: keyof Form, label: string, placeholder: string, type = 'text') => (
    <Input
      label={label}
      labelPlacement="outside"
      placeholder={placeholder}
      type={type}
      variant="bordered"
      value={form[key]}
      onValueChange={(value) => update(key, value)}
      isInvalid={!!errors[key]}
      errorMessage={errors[key]}
    />
  );

  return (
    <AuthShell
      title="Deliver for Quick Ads"
      quote="Connect your WhatsApp, send the advertisements and earn for every message that lands."
      image={<Rocket className="h-full w-full" />}
    >
      <h1 className="text-2xl font-semibold tracking-tight">Create a worker account</h1>
      <p className="mt-1 text-sm text-default-500">Use your own name and the WhatsApp number you will connect.</p>
      <form onSubmit={submit} className="mt-8 flex flex-col gap-4">
        {field('name', 'Full name', 'Ada Okafor')}
        {field('email', 'Email', 'you@example.com')}
        {field('phone', 'WhatsApp number', '+234 800 000 0000')}
        {field('password', 'Password', 'At least 8 characters', 'password')}
        {error && <p className="text-sm text-danger">{error}</p>}
        <Button type="submit" color="primary" isLoading={busy} className="mt-2 font-medium">
          Create worker account
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-default-500">
        Already have one? <Link href="/login" className="text-primary">Log in</Link>
      </p>
    </AuthShell>
  );
}
