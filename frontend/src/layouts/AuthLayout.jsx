import React from 'react';
import { Outlet } from 'react-router-dom';

export const AuthLayout = () => {
  return (
    <div className="min-h-screen w-full flex flex-col bg-white dark:bg-[#0c0e14] overflow-y-auto lg:overflow-hidden lg:h-screen">
      <Outlet />
    </div>
  );
};

export default AuthLayout;
