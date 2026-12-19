import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useIsPhone } from "../hooks/useMediaQuery";

/**
 * The Weekly timeline needs seven readable columns, so on phones it goes to Daily
 * for the same date instead. (Monthly has its own phone layout.)
 */
export function DesktopOnlyRoute({ children }: { children: ReactNode }) {
  const isPhone = useIsPhone();
  const { search } = useLocation();
  if (isPhone) return <Navigate to={{ pathname: "/", search }} replace />;
  return <>{children}</>;
}