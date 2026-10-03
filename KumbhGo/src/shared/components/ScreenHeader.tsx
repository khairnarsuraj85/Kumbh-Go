import React from 'react';
import { Heading } from './Kit';
export function ScreenHeader(props: {
  eyebrow: string;
  title: string;
  subtitle: string;
}) {
  return <Heading {...props} />;
}
