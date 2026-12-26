import { useState } from 'react';
import { cn } from '@/lib/utils';
import { categoryStyle } from './categoryStyle';

export function EquipmentImage({ src, category, name, className, iconClassName }) {
  const [failed, setFailed] = useState(false);
  const { icon: Icon, gradient } = categoryStyle(category);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        loading="lazy"
        onError={() => setFailed(true)}
        className={cn('object-cover', className)}
      />
    );
  }
  return (
    <div
      role="img"
      aria-label={name}
      className={cn('flex items-center justify-center bg-gradient-to-br', gradient, className)}
    >
      <Icon className={cn('h-10 w-10 text-white/90 drop-shadow', iconClassName)} aria-hidden />
    </div>
  );
}
