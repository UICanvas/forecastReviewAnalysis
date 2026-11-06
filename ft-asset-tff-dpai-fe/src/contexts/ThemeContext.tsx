import { createContext, useEffect, useState } from "react";
import type { ThemeContextType, ThemeProviderType } from "../types/globalTypes";
import { Theme } from "@carbon/react";

export const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider = ({ children }: ThemeProviderType) => {

    const [theme, setTheme] = useState(
        localStorage.getItem("theme") || "dark"
    );

    const toggleTheme = () => {
        const newTheme = theme === "light" ? "dark" : "light";
        setTheme(newTheme);
        localStorage.setItem("theme", newTheme);
    };

    useEffect(() => {
        document.body.className = theme;
    }, [theme]);

    const carbonTheme = theme === "light" ? "g10" : "g100";

    return (
        <Theme theme={carbonTheme}>
            <ThemeContext.Provider value={{ theme, toggleTheme } as ThemeContextType}>
                {children}
            </ThemeContext.Provider>
        </Theme>
    );
};