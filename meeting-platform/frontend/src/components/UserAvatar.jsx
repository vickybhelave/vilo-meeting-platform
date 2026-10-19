import React from 'react';

const statusColors = {
  active: 'bg-emerald-500 ring-white dark:ring-slate-900',
  busy: 'bg-rose-500 ring-white dark:ring-slate-900',
  away: 'bg-amber-500 ring-white dark:ring-slate-900',
  inactive: 'bg-slate-400 ring-white dark:ring-slate-900',
};

export const UserAvatar = ({ user, size = 'md', showStatus = true, className = '' }) => {
  const sizeClasses = {
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-14 h-14 text-base font-semibold',
    xl: 'w-20 h-20 text-xl font-bold',
  };

  const statusDotSizes = {
    sm: 'w-2.5 h-2.5 -bottom-0.5 -right-0.5 ring-1',
    md: 'w-3 h-3 bottom-0 right-0 ring-2',
    lg: 'w-3.5 h-3.5 bottom-0.5 right-0.5 ring-2',
    xl: 'w-4 h-4 bottom-1 right-1 ring-2',
  };

  const name = user?.name || 'User';
  const photo = user?.profilePhoto;
  const status = user?.status || 'active';

  // Compute initials
  const initials = name
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {photo ? (
        <img
          src={photo}
          alt={name}
          className={`${sizeClasses[size] || sizeClasses.md} rounded-full object-cover ring-1 ring-slate-200 dark:ring-slate-700 shadow-sm`}
          onError={(e) => {
            // Fallback to initials if photo fails to load
            e.currentTarget.style.display = 'none';
            if (e.currentTarget.nextSibling) {
              e.currentTarget.nextSibling.style.display = 'flex';
            }
          }}
        />
      ) : null}

      <div
        style={{ display: photo ? 'none' : 'flex' }}
        className={`${sizeClasses[size] || sizeClasses.md} rounded-full bg-gradient-to-tr from-indigo-600 to-violet-500 text-white items-center justify-center font-medium shadow-sm ring-1 ring-slate-200 dark:ring-slate-700`}
      >
        {initials}
      </div>

      {showStatus && (
        <span
          className={`absolute rounded-full ${statusColors[status] || statusColors.active} ${statusDotSizes[size] || statusDotSizes.md}`}
          title={`Status: ${status}`}
        />
      )}
    </div>
  );
};

export default UserAvatar;
