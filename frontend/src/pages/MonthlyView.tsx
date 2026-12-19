import { MobileMonthView } from "../components/Calendar/MobileMonthView";
import { useIsPhone } from "../hooks/useMediaQuery";
import { CalendarView } from "./CalendarView";

/** Monthly route: full grid on tablets and desktops, dot grid plus day list on phones. */
export function MonthlyView() {
  return useIsPhone() ? <MobileMonthView /> : <CalendarView />;
}