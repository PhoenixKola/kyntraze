import { createContext, useContext } from 'react';

/** Where a game's top-level Back really goes, in words ("Back to the title" / "Back to the Living Nexus"), set by the shell around each game root. */
export const ExitLabel = createContext('Back to the title');
export const useExitLabel = () => useContext(ExitLabel);
