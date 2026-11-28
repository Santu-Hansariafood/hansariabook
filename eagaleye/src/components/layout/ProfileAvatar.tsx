import { useState } from "react";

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
    <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-900 text-xs font-semibold text-secondary-200 dark:bg-primary-600 dark:text-secondary-100">
      {profilePhoto && failedPhoto !== profilePhoto ? (
        <img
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
