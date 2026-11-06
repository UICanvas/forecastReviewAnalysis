import type { ReactElement } from "react";
import { Navigate } from "react-router-dom";
import { useSelector } from "react-redux";
import type { StateType } from "../types/globalTypes";

interface ProtectedRouteType {
  children: ReactElement;
  allowedRoles?: string[];
}

const ProtectedRoute = ({ children, allowedRoles }: ProtectedRouteType) => {
  const isAuthenticated = useSelector(
    (state: StateType) => state.main.isAuthenticated,
  );
  const user = useSelector((state: StateType) => state.main.user);

  // Login check
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // Role check
  const userRole = user?.role || "Admin";
  if (allowedRoles && !allowedRoles.includes(userRole)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return children;
};

export default ProtectedRoute;
