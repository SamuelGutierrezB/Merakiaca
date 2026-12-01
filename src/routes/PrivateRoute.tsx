import type { ReactNode } from "react";
import { useAuthStore } from "@/store/authStore";

interface PrivateRouteProps {
  children: ReactNode;
}

export const PrivateRoute = ({ children }: PrivateRouteProps) => {
  const { initialized, loading, authError, retryAuth } = useAuthStore();

  if (authError) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center max-w-sm px-4">
          <p className="text-gray-700 dark:text-gray-200 mb-4">
            No pudimos cargar tu sesión. Revisa tu conexión e intenta de
            nuevo.
          </p>
          <button
            onClick={() => retryAuth()}
            className="bg-[#2391C3] hover:bg-[#1A6B8E] text-white font-bold px-6 py-3 rounded-lg transition-colors"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  if (!initialized || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return <>{children}</>;
};
