import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FieldError, Label } from '@/components/ui/label';
import { Alert } from '@/components/ui/misc';
import { useAuth } from '@/context/AuthContext';
import { getErrorMessage } from '@/lib/api';

const schema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
    email: z.string().trim().email('Enter a valid email'),
    password: z.string().min(8, 'At least 8 characters').max(72),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    path: ['confirm'],
    message: 'Passwords do not match',
  });

export default function Register() {
  const { register: signUp } = useAuth();
  const navigate = useNavigate();
  const [formError, setFormError] = useState(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) });

  const onSubmit = async ({ name, email, password }) => {
    setFormError(null);
    try {
      await signUp({ name, email, password });
      toast.success('Account created — welcome to ResourceHub!');
      navigate('/', { replace: true });
    } catch (err) {
      setFormError(getErrorMessage(err, 'Could not create your account'));
    }
  };

  const field = (name, label, props) => (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} aria-invalid={Boolean(errors[name])} {...props} {...register(name)} />
      <FieldError>{errors[name]?.message}</FieldError>
    </div>
  );

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Student accounts can browse and request equipment."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {formError && <Alert variant="destructive" icon={AlertCircle} title={formError} />}
        {field('name', 'Full name', { autoComplete: 'name', placeholder: 'Ali Khan' })}
        {field('email', 'University email', {
          type: 'email',
          autoComplete: 'email',
          placeholder: 'you@cui.edu.pk',
        })}
        {field('password', 'Password', { type: 'password', autoComplete: 'new-password' })}
        {field('confirm', 'Confirm password', { type: 'password', autoComplete: 'new-password' })}
        <Button type="submit" className="w-full" size="lg" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="animate-spin" />} Create account
        </Button>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        Already registered?{' '}
        <Link to="/login" className="font-medium text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
