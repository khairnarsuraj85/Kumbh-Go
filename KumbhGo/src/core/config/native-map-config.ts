import { createContext } from 'react';

// Supplied by the installed native build, not Metro's JavaScript configuration.
// This prevents mounting an unconfigured Google SDK after a JS-only reload.
export const GoogleMapsConfiguredContext = createContext(false);
