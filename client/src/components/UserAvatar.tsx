import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { AVATAR_PRESETS } from '@/lib/avatarPresets';
import { cn, getInitials } from '@/lib/utils';

export function UserAvatar({
  name,
  avatarUrl,
  className,
  fallbackClassName,
}: {
  name?: string;
  avatarUrl?: string;
  className?: string;
  fallbackClassName?: string;
}) {
  const preset = avatarUrl ? AVATAR_PRESETS.find((p) => p.id === avatarUrl) : undefined;
  const isImageUrl = Boolean(avatarUrl && !avatarUrl.startsWith('preset:'));

  if (preset) {
    const PresetIcon = preset.icon;
    return (
      <Avatar className={className}>
        <AvatarFallback className={cn(preset.bgClass, fallbackClassName)}>
          <PresetIcon className="size-[52%]" aria-hidden="true" />
        </AvatarFallback>
      </Avatar>
    );
  }

  return (
    <Avatar className={className}>
      {isImageUrl && avatarUrl && <AvatarImage src={avatarUrl} alt={name || 'Profile'} />}
      <AvatarFallback className={fallbackClassName}>{getInitials(name)}</AvatarFallback>
    </Avatar>
  );
}
