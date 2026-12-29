"use client";

import { createContext, useContext } from "react";
import type { Character } from "@/lib/workout/render";

/** Which demo athlete (female / male) the exercise figures show; from the body profile (getDemoCharacter). */
const CharacterContext = createContext<Character>("female");

export const CharacterProvider = CharacterContext.Provider;
export const useCharacter = () => useContext(CharacterContext);
