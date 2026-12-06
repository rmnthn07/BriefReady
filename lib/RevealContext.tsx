"use client";
import { createContext, useContext } from "react";

/** true once the circular reveal has started – views use it to start their own animations. */
export const RevealContext = createContext(false);
export const useRevealed = () => useContext(RevealContext);
