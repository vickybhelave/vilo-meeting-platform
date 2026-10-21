import React from 'react';

const statusColors = {
  active: 'bg-emerald-500 ring-white dark:ring-slate-900',
  busy: 'bg-rose-500 ring-white dark:ring-slate-900',
  away: 'bg-amber-500 ring-white dark:ring-slate-900',
  inactive: 'bg-slate-400 ring-white dark:ring-slate-900',
};

export const UserAvatar = ({
  user,
  photo: directPhoto = '',
  size = 'md',
  showStatus = true,
  customGradient = '',
  className = '',
}) => {
  const sizeClasses = {
    xs: 'w-6 h-6 text-[10px]',
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-14 h-14 text-base font-semibold',
    xl: 'w-20 h-20 text-xl font-bold',
    '2xl': 'w-28 h-28 text-3xl font-bold',
    '3xl': 'w-36 h-36 text-4xl font-bold',
    '4xl': 'w-44 h-44 text-5xl font-extrabold',
  };

  const statusDotSizes = {
    xs: 'w-2 h-2 -bottom-0.5 -right-0.5 ring-1',
    sm: 'w-2.5 h-2.5 -bottom-0.5 -right-0.5 ring-1',
    md: 'w-3 h-3 bottom-0 right-0 ring-2',
    lg: 'w-3.5 h-3.5 bottom-0.5 right-0.5 ring-2',
    xl: 'w-4 h-4 bottom-1 right-1 ring-2',
    '2xl': 'w-5 h-5 bottom-1.5 right-1.5 ring-2',
    '3xl': 'w-6 h-6 bottom-2 right-2 ring-2',
    '4xl': 'w-7 h-7 bottom-2.5 right-2.5 ring-4',
  };

  const name = user?.name || (typeof user === 'string' ? user : 'User');
  const photo =
    directPhoto ||
    user?.profilePhoto ||
    user?.photoURL ||
    user?.photo ||
    user?.picture ||
    user?.avatar ||
    user?.image ||
    user?.avatarUrl ||
    (typeof user === 'string' && (user.startsWith('http') || user.startsWith('data:') || user.startsWith('/')) ? user : '');

  const status = user?.status || 'active';

  // Compute initials
  const initials = name
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'U';

  return (
    <div
      className={`relative flex items-center justify-center shrink-0 rounded-full aspect-square ${
        sizeClasses[size] || sizeClasses.md
      } ${className}`}
    >
      <div className="w-full h-full rounded-full overflow-hidden flex items-center justify-center">
        {photo ? (
          <img
            src={photo}
            alt={name}
            referrerPolicy="no-referrer"
            loading="eager"
            className="w-full h-full rounded-full object-cover block select-none pointer-events-none"
            onError={(e) => {
              // Fallback to initials if photo completely fails to load
              e.currentTarget.style.display = 'none';
              const fallbackEl = e.currentTarget.parentElement?.querySelector('.user-avatar-initials');
              if (fallbackEl) {
                fallbackEl.style.display = 'flex';
              }
            }}
          />
        ) : null}

        <div
          style={{ display: photo ? 'none' : 'flex' }}
          className={`user-avatar-initials w-full h-full rounded-full bg-gradient-to-tr ${
            customGradient || 'from-indigo-600 to-violet-500'
          } text-white items-center justify-center font-bold select-none`}
        >
          {initials}
        </div>
      </div>

      {showStatus && (
        <span
          className={`absolute rounded-full ${statusColors[status] || statusColors.active} ${
            statusDotSizes[size] || statusDotSizes.md
          }`}
          title={`Status: ${status}`}
        />
      )}
    </div>
  );
};

export default UserAvatar;
