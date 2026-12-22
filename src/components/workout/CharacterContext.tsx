"use client";

import { createContext, useContext } from "react";
import type { Character } from "@/lib/workout/render";

/** Which demo athlete (female / male) the exercise figures show; set once on the Workout page. */
const CharacterContext = createContext<Character>("female");

export const CharacterProvider = CharacterContext.Provider;
export const useCharacter = () => useContext(CharacterContext);
