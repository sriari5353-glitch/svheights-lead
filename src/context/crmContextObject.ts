import { createContext } from "react";
import type { CRMContextValue } from "./CRMContext";

// Kept in its own file so editing CRMContext.tsx does not create a second context
// object during a hot update, which made useCRM lose its provider and blank the page.
export const CRMContext = createContext<CRMContextValue | undefined>(undefined);
