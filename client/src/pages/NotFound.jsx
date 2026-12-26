import { ArrowLeft, Home, SearchX } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';

export default function NotFound({ title = 'Page not found', message }) {
  const navigate = useNavigate();
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
      <div className="relative mb-6">
        <div className="absolute inset-0 rounded-full bg-blue-500/20 blur-2xl" />
        <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl bg-blue-50 text-primary ring-1 ring-blue-200 dark:bg-blue-950 dark:ring-blue-900">
          <SearchX className="h-12 w-12" aria-hidden />
        </div>
      </div>
      <p className="text-sm font-semibold text-primary">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        {message ?? 'The page you’re looking for doesn’t exist or may have been moved.'}
      </p>
      <div className="mt-6 flex gap-2">
        <Button variant="outline" onClick={() => navigate(-1)}>
          <ArrowLeft /> Go back
        </Button>
        <Button asChild>
          <Link to="/">
            <Home /> Dashboard
          </Link>
        </Button>
      </div>
    </div>
  );
}
