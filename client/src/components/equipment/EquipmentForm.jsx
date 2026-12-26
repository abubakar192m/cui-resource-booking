import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { FieldError, Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useCreateEquipment, useUpdateEquipment } from '@/hooks/useEquipment';
import { getErrorMessage } from '@/lib/api';

const schema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  category: z.string().trim().min(2, 'Category is required').max(60),
  location: z.string().trim().max(120).optional(),
  description: z.string().trim().max(2000).optional(),
  imageUrl: z.union([z.literal(''), z.string().trim().url('Enter a valid URL')]).optional(),
  totalQuantity: z.coerce
    .number({ invalid_type_error: 'Enter a number' })
    .int('Whole numbers only')
    .min(0, 'Cannot be negative')
    .max(10000),
});

const toFormValues = (item) => ({
  name: item?.name ?? '',
  category: item?.category ?? '',
  location: item?.location ?? '',
  description: item?.description ?? '',
  imageUrl: item?.imageUrl ?? '',
  totalQuantity: item?.totalQuantity ?? 1,
});

export function EquipmentForm({ open, onOpenChange, item, categories = [] }) {
  const isEdit = Boolean(item);
  const create = useCreateEquipment();
  const update = useUpdateEquipment();
  const mutation = isEdit ? update : create;

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema), defaultValues: toFormValues(item) });

  useEffect(() => {
    if (open) reset(toFormValues(item));
  }, [open, item, reset]);

  const onSubmit = async (values) => {
    try {
      if (isEdit) await update.mutateAsync({ id: item.id, ...values });
      else await create.mutateAsync(values);
      toast.success(isEdit ? `${values.name} updated` : `${values.name} added to the catalogue`);
      onOpenChange(false);
    } catch (err) {
      const code = err.response?.data?.code;
      if (code === 'QUANTITY_BELOW_ON_LOAN') {
        setError('totalQuantity', { message: getErrorMessage(err) });
      } else {
        toast.error(getErrorMessage(err, 'Could not save equipment'));
      }
    }
  };

  const field = (name, label, input) => (
    <div className="space-y-1.5">
      <Label htmlFor={`eq-${name}`}>{label}</Label>
      {input}
      <FieldError id={`eq-${name}-error`}>{errors[name]?.message}</FieldError>
    </div>
  );

  const aria = (name) => ({
    id: `eq-${name}`,
    'aria-invalid': Boolean(errors[name]),
    'aria-describedby': errors[name] ? `eq-${name}-error` : undefined,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit equipment' : 'Add equipment'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'Changing the total keeps units already on loan reserved.'
              : 'New items are immediately visible in the catalogue.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
          {field(
            'name',
            'Name',
            <Input {...aria('name')} {...register('name')} placeholder="Oscilloscope" />,
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            {field(
              'category',
              'Category',
              <>
                <Input
                  {...aria('category')}
                  list="eq-categories"
                  {...register('category')}
                  placeholder="Electronics"
                />
                <datalist id="eq-categories">
                  {categories.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </>,
            )}
            {field(
              'totalQuantity',
              'Total quantity',
              <Input
                {...aria('totalQuantity')}
                type="number"
                min={0}
                {...register('totalQuantity')}
              />,
            )}
          </div>
          {field(
            'location',
            'Location',
            <Input {...aria('location')} {...register('location')} placeholder="Electronics Lab" />,
          )}
          {field(
            'imageUrl',
            'Image URL (optional)',
            <Input {...aria('imageUrl')} {...register('imageUrl')} placeholder="https://…" />,
          )}
          {field(
            'description',
            'Description',
            <Textarea {...aria('description')} {...register('description')} rows={3} />,
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending && <Loader2 className="animate-spin" />}
              {isEdit ? 'Save changes' : 'Add equipment'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
