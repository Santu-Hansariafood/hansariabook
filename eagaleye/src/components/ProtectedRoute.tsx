import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Loading from "./ui/Loading";

const ProtectedRoute = () => {
  const { user, isInitialized } = useAuth();

  if (!isInitialized) {
    return <Loading fullscreen label="Preparing your workspace" />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
};

export default ProtectedRoute;
