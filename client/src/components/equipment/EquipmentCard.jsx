import { motion } from 'framer-motion';
import { MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { EquipmentImage } from './EquipmentImage';
import { StockBar } from './StockBar';

export function EquipmentCard({ item }) {
  const outOfStock = item.availableQuantity <= 0;
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -4 }}
      transition={{ type: 'spring', stiffness: 300, damping: 24 }}
    >
      <Link
        to={`/equipment/${item.id}`}
        className="group relative block overflow-hidden rounded-2xl border bg-card shadow-sm transition-shadow hover:shadow-lg focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="relative aspect-[16/10] overflow-hidden">
          <EquipmentImage
            src={item.imageUrl}
            category={item.category}
            name={item.name}
            className="h-full w-full transition-transform duration-500 group-hover:scale-105"
          />
          {outOfStock && (
            <div className="absolute right-[-36px] top-4 w-36 rotate-45 bg-rose-500 py-1 text-center text-[11px] font-semibold uppercase tracking-wide text-white shadow">
              Out of stock
            </div>
          )}
          {!item.isActive && (
            <Badge variant="slate" className="absolute left-3 top-3">
              Inactive
            </Badge>
          )}
        </div>
        <div className="space-y-3 p-4">
          <div className="space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <h3 className="line-clamp-1 font-semibold">{item.name}</h3>
              <Badge variant="blue" className="shrink-0">
                {item.category}
              </Badge>
            </div>
            {item.location && (
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <MapPin className="h-3.5 w-3.5" aria-hidden /> {item.location}
              </p>
            )}
          </div>
          <StockBar
            available={item.availableQuantity}
            total={item.totalQuantity}
            equipmentId={item.id}
          />
        </div>
      </Link>
    </motion.div>
  );
}
