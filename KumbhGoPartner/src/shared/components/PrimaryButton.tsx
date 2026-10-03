import React from 'react';
import { Button } from './Kit';
export function PrimaryButton(props: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
}) {
  return <Button {...props} />;
}
