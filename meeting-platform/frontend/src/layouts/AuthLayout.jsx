import React from 'react';
import { Outlet } from 'react-router-dom';

export const AuthLayout = () => {
  return (
    <div className="h-screen max-h-screen w-full flex flex-col bg-white dark:bg-[#0c0e14] overflow-hidden">
      <Outlet />
    </div>
  );
};

export default AuthLayout;
