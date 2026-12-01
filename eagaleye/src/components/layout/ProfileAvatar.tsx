import { useState } from "react";
import LazyImage from "../ui/LazyImage";

interface ProfileAvatarProps {
  name: string;
  profilePhoto?: string | null;
}

export const getNameInitials = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "HO";
  const firstInitial = parts[0][0];
  const lastInitial = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return `${firstInitial}${lastInitial}`.toUpperCase();
};

const ProfileAvatar = ({ name, profilePhoto }: ProfileAvatarProps) => {
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);

  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-primary-800 to-primary-950 text-xs font-semibold text-secondary-200 ring-1 ring-primary-950/10 dark:from-secondary-600 dark:to-secondary-900 dark:text-white dark:ring-white/10">
      {profilePhoto && failedPhoto !== profilePhoto ? (
        <LazyImage
          src={profilePhoto}
          alt={`${name} profile photo`}
          className="h-full w-full object-cover"
          onError={() => setFailedPhoto(profilePhoto)}
        />
      ) : (
        getNameInitials(name)
      )}
    </span>
  );
};

export default ProfileAvatar;
