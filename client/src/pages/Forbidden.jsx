import { ArrowLeft, ShieldX } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';

export default function Forbidden() {
  const navigate = useNavigate();
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
      <div className="relative mb-6">
        <div className="absolute inset-0 rounded-full bg-rose-500/20 blur-2xl" />
        <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl bg-rose-50 text-rose-500 ring-1 ring-rose-200 dark:bg-rose-950 dark:ring-rose-900">
          <ShieldX className="h-12 w-12" aria-hidden />
        </div>
      </div>
      <p className="text-sm font-semibold text-rose-500">403 · Forbidden</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">
        You don’t have access to this page
      </h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        Your role doesn’t include this area. If you think that’s a mistake, ask an administrator.
      </p>
      <Button className="mt-6" variant="outline" onClick={() => navigate(-1)}>
        <ArrowLeft /> Go back
      </Button>
    </div>
  );
}
