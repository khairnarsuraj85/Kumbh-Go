import React, { ReactNode } from 'react';
import { Page } from './Kit';
export function Screen({ children }: { children: ReactNode }) {
  return <Page>{children}</Page>;
}
