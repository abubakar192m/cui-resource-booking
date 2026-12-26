import { useState } from 'react';
import { ClipboardList, Pencil, Plus, PowerOff, RotateCcw, Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ConfirmDialog, EmptyState, ErrorState, PageHeader } from '@/components/common';
import { EquipmentForm } from '@/components/equipment/EquipmentForm';
import { EquipmentImage } from '@/components/equipment/EquipmentImage';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/misc';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  useCategories,
  useDeactivateEquipment,
  useEquipmentList,
  useUpdateEquipment,
} from '@/hooks/useEquipment';
import { getErrorMessage } from '@/lib/api';
import { cn, stockTone } from '@/lib/utils';

export default function ManageEquipment() {
  const { data, isLoading, error, refetch } = useEquipmentList({
    includeInactive: true,
    sort: 'name',
    page: 1,
    pageSize: 50,
  });
  const { data: categories } = useCategories();
  const deactivate = useDeactivateEquipment();
  const update = useUpdateEquipment();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [toDeactivate, setToDeactivate] = useState(null);

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const confirmDeactivate = () => {
    const item = toDeactivate;
    setToDeactivate(null);
    deactivate.mutate(item.id, {
      onSuccess: () => toast.success(`${item.name} deactivated`),
      onError: (err) =>
        toast.error(getErrorMessage(err), { description: 'Complete or cancel those loans first.' }),
    });
  };

  const reactivate = (item) =>
    update.mutate(
      { id: item.id, isActive: true },
      {
        onSuccess: () => toast.success(`${item.name} is back in the catalogue`),
        onError: (err) => toast.error(getErrorMessage(err)),
      },
    );

  return (
    <div>
      <PageHeader
        title="Manage equipment"
        description="Add, edit and deactivate catalogue items."
        actions={
          <Button onClick={openCreate}>
            <Plus /> Add equipment
          </Button>
        }
      />

      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : isLoading ? (
        <Card className="space-y-2 p-4">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </Card>
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={Wrench}
          title="No equipment yet"
          description="Add the first item to the catalogue."
          action={
            <Button onClick={openCreate}>
              <Plus /> Add equipment
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead>Category</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Available</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((item) => {
                const tone = stockTone(item.availableQuantity, item.totalQuantity);
                return (
                  <TableRow key={item.id} className={!item.isActive ? 'opacity-60' : undefined}>
                    <TableCell>
                      <Link
                        to={`/equipment/${item.id}`}
                        className="flex items-center gap-3 hover:text-primary"
                      >
                        <EquipmentImage
                          src={item.imageUrl}
                          category={item.category}
                          name={item.name}
                          className="h-10 w-10 shrink-0 rounded-xl"
                          iconClassName="h-5 w-5"
                        />
                        <div>
                          <p className="font-medium">{item.name}</p>
                          <p className="text-xs text-muted-foreground">{item.location || '—'}</p>
                        </div>
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Badge variant="blue">{item.category}</Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{item.totalQuantity}</TableCell>
                    <TableCell
                      className={cn(
                        'text-right font-semibold tabular-nums',
                        tone === 'high' && 'text-emerald-600 dark:text-emerald-400',
                        tone === 'medium' && 'text-amber-600 dark:text-amber-400',
                        (tone === 'low' || tone === 'out') && 'text-rose-600 dark:text-rose-400',
                      )}
                    >
                      {item.availableQuantity}
                    </TableCell>
                    <TableCell>
                      {item.isActive ? (
                        <Badge variant="emerald">Active</Badge>
                      ) : (
                        <Badge variant="slate">Inactive</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" asChild title="Loans">
                          <Link
                            to={`/staff/equipment/${item.id}/loans`}
                            aria-label={`Loans of ${item.name}`}
                          >
                            <ClipboardList />
                          </Link>
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Edit"
                          aria-label={`Edit ${item.name}`}
                          onClick={() => {
                            setEditing(item);
                            setFormOpen(true);
                          }}
                        >
                          <Pencil />
                        </Button>
                        {item.isActive ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Deactivate"
                            aria-label={`Deactivate ${item.name}`}
                            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950"
                            onClick={() => setToDeactivate(item)}
                          >
                            <PowerOff />
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Reactivate"
                            aria-label={`Reactivate ${item.name}`}
                            onClick={() => reactivate(item)}
                          >
                            <RotateCcw />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}

      <EquipmentForm
        open={formOpen}
        onOpenChange={setFormOpen}
        item={editing}
        categories={categories}
      />
      <ConfirmDialog
        open={Boolean(toDeactivate)}
        onOpenChange={(open) => !open && setToDeactivate(null)}
        title={`Deactivate ${toDeactivate?.name}?`}
        description="It disappears from the student catalogue. Items with pending or confirmed loans cannot be deactivated."
        confirmLabel="Deactivate"
        variant="destructive"
        onConfirm={confirmDeactivate}
      />
    </div>
  );
}
