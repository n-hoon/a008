import {
  Cloud,
  Trees,
  Waves,
  Moon,
  Leaf,
  Sun,
  Sunrise,
  Sprout,
} from 'lucide-react';
import type { AvatarId, AvatarTone } from '../types';

interface AvatarBadgeProps {
  avatarId: AvatarId;
  tone: AvatarTone;
  size?: 'sm' | 'md' | 'lg';
}

const TONE_CLASSES: Record<AvatarTone, string> = {
  sage: 'bg-[#E3ECE8] text-[#1F5E52]',
  mist: 'bg-[#E5EBEF] text-[#2B4C5E]',
  sand: 'bg-[#EFECE4] text-[#5C4E38]',
  dusk: 'bg-[#EAE7EF] text-[#473D5C]',
  clay: 'bg-[#F0E7E2] text-[#6B4235]',
  moss: 'bg-[#E6ECE2] text-[#355233]',
};

const SIZE_CLASSES = {
  sm: 'w-8 h-8 rounded-lg',
  md: 'w-10 h-10 rounded-xl',
  lg: 'w-12 h-12 rounded-xl',
};

const ICON_SIZES = {
  sm: 'w-4 h-4',
  md: 'w-5 h-5',
  lg: 'w-6 h-6',
};

export function AvatarBadge({ avatarId, tone, size = 'md' }: AvatarBadgeProps) {
  const toneClass = TONE_CLASSES[tone] || TONE_CLASSES.sage;
  const sizeClass = SIZE_CLASSES[size];
  const iconClass = ICON_SIZES[size];

  const renderIcon = () => {
    switch (avatarId) {
      case 'cloud':
        return <Cloud className={iconClass} strokeWidth={1.75} />;
      case 'forest':
        return <Trees className={iconClass} strokeWidth={1.75} />;
      case 'wave':
        return <Waves className={iconClass} strokeWidth={1.75} />;
      case 'moon':
        return <Moon className={iconClass} strokeWidth={1.75} />;
      case 'leaf':
        return <Leaf className={iconClass} strokeWidth={1.75} />;
      case 'star':
        return <Sun className={iconClass} strokeWidth={1.75} />;
      case 'dawn':
        return <Sunrise className={iconClass} strokeWidth={1.75} />;
      case 'pebble':
      default:
        return <Sprout className={iconClass} strokeWidth={1.75} />;
    }
  };

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 ${sizeClass} ${toneClass}`}
      aria-hidden="true"
    >
      {renderIcon()}
    </span>
  );
}
