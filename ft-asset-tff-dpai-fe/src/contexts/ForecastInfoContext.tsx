import { createContext, type ReactNode } from "react";
import type { ForecastInformation, StateType } from "../types/globalTypes";
import { useSelector } from "react-redux";

const ForecastInfoContext = createContext<ForecastInformation | null>(null);

// Provider component
export const ForecastInfoProvider = ({ children }: { children: ReactNode }) => {

    const forecastInfo = useSelector((state: StateType) => state.forecastInsights.forecastInformation) as ForecastInformation;

    return (
        <ForecastInfoContext.Provider value={forecastInfo}>
            {children}
        </ForecastInfoContext.Provider>
    );
};

export default ForecastInfoContext;