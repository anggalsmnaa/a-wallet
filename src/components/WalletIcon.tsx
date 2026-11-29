import { Banknote, CreditCard, Landmark, Smartphone } from 'lucide-react';
import type { WalletType } from '../types';

interface WalletIconProps {
  type: WalletType;
  className?: string;
}

export function WalletIcon({ type, className = 'h-5 w-5' }: WalletIconProps) {
  switch (type) {
    case 'cash':
      return <Banknote className={className} aria-hidden="true" />;
    case 'bank':
      return <Landmark className={className} aria-hidden="true" />;
    case 'ewallet':
      return <Smartphone className={className} aria-hidden="true" />;
    case 'credit':
      return <CreditCard className={className} aria-hidden="true" />;
  }
}
