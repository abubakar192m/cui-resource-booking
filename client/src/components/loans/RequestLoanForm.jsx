import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { addDays, differenceInCalendarDays } from 'date-fns';
import { AlertTriangle, Loader2, Minus, Plus, Send } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { FieldError, Label } from '@/components/ui/label';
import { Alert } from '@/components/ui/misc';
import { Textarea } from '@/components/ui/textarea';
import { equipmentKeys } from '@/hooks/useEquipment';
import { useRequestLoan } from '@/hooks/useLoans';
import { getErrorCode, getErrorMessage } from '@/lib/api';
import { toIsoDay } from '@/lib/utils';

const MAX_DAYS = 30;

const schema = z
  .object({
    quantity: z.coerce
      .number()
      .int('Whole units only')
      .min(1, 'At least 1 unit')
      .max(50, 'At most 50 units'),
    startDate: z.string().min(1, 'Pick a start date'),
    endDate: z.string().min(1, 'Pick an end date'),
    purpose: z.string().max(500).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.startDate < toIsoDay(new Date())) {
      ctx.addIssue({
        code: 'custom',
        path: ['startDate'],
        message: 'Start date cannot be in the past',
      });
    }
    const days = differenceInCalendarDays(new Date(v.endDate), new Date(v.startDate));
    if (days <= 0)
      ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'End must be after start' });
    else if (days > MAX_DAYS) {
      ctx.addIssue({ code: 'custom', path: ['endDate'], message: `Max ${MAX_DAYS} days per loan` });
    }
  });

export function RequestLoanForm({ equipment }) {
  const queryClient = useQueryClient();
  const request = useRequestLoan(equipment.id);
  const [conflict, setConflict] = useState(null);
  const [created, setCreated] = useState(null);
  const max = Math.min(equipment.availableQuantity, 50);
  const today = toIsoDay(new Date());

  const {
    control,
    register,
    handleSubmit,
    reset,
    setValue,
    getValues,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      quantity: 1,
      startDate: today,
      endDate: toIsoDay(addDays(new Date(), 7)),
      purpose: '',
    },
  });

  useEffect(() => {
    if (max > 0 && getValues('quantity') > max) setValue('quantity', max);
  }, [max, getValues, setValue]);

  const onSubmit = async (values) => {
    setConflict(null);
    try {
      const loan = await request.mutateAsync(values);
      setCreated(loan);
      toast.success(`Requested ${values.quantity} × ${equipment.name}`, {
        description: 'Staff will review your request shortly.',
      });
      reset({ ...values, quantity: 1, purpose: '' });
    } catch (err) {
      if (getErrorCode(err) === 'NOT_ENOUGH_UNITS') {
        const left = err.response.data.details?.availableQuantity ?? 0;
        setConflict(left);
        queryClient.setQueryData(equipmentKeys.detail(equipment.id), (old) =>
          old ? { ...old, availableQuantity: left } : old,
        );
      } else {
        toast.error(getErrorMessage(err, 'Could not request this loan'));
      }
    }
  };

  const disabled = max <= 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Request a loan</CardTitle>
        <CardDescription>
          Units are reserved as soon as you submit. Staff confirm the request.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {conflict !== null && (
            <Alert variant="destructive" icon={AlertTriangle} title="Not enough units left">
              {conflict > 0
                ? `Only ${conflict} unit${conflict === 1 ? '' : 's'} left — lower the quantity and try again.`
                : 'Someone just took the last unit. Try again later.'}
            </Alert>
          )}
          {created && (
            <Alert variant="success" title="Request sent">
              Track it in{' '}
              <Link to="/my-loans" className="font-medium underline">
                My Loans
              </Link>
              .
            </Alert>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="loan-quantity">Quantity</Label>
            <Controller
              control={control}
              name="quantity"
              render={({ field }) => (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Decrease quantity"
                    disabled={disabled || field.value <= 1}
                    onClick={() => field.onChange(Math.max(1, Number(field.value) - 1))}
                  >
                    <Minus />
                  </Button>
                  <Input
                    id="loan-quantity"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={max}
                    className="w-20 text-center tabular-nums"
                    disabled={disabled}
                    aria-invalid={Boolean(errors.quantity)}
                    {...field}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Increase quantity"
                    disabled={disabled || field.value >= max}
                    onClick={() => field.onChange(Math.min(max, Number(field.value) + 1))}
                  >
                    <Plus />
                  </Button>
                  <span className="text-sm text-muted-foreground">of {max} available</span>
                </div>
              )}
            />
            <FieldError>{errors.quantity?.message}</FieldError>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="loan-start">Start date</Label>
              <Input
                id="loan-start"
                type="date"
                min={today}
                disabled={disabled}
                aria-invalid={Boolean(errors.startDate)}
                {...register('startDate')}
              />
              <FieldError>{errors.startDate?.message}</FieldError>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="loan-end">End date</Label>
              <Input
                id="loan-end"
                type="date"
                min={today}
                disabled={disabled}
                aria-invalid={Boolean(errors.endDate)}
                {...register('endDate')}
              />
              <FieldError>{errors.endDate?.message}</FieldError>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="loan-purpose">Purpose (optional)</Label>
            <Textarea
              id="loan-purpose"
              rows={3}
              disabled={disabled}
              placeholder="e.g. Signals & Systems lab assignment"
              {...register('purpose')}
            />
          </div>

          <Button type="submit" className="w-full" disabled={disabled || request.isPending}>
            {request.isPending ? <Loader2 className="animate-spin" /> : <Send />}
            {disabled ? 'Currently unavailable' : 'Request loan'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
