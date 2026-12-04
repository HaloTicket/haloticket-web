import { createContext, useContext } from "react";
import { monitoringApi } from "@/services/monitoringApi";

export const MonitoringClientContext = createContext(monitoringApi);

export function useMonitoringApi() {
  return useContext(MonitoringClientContext);
}
