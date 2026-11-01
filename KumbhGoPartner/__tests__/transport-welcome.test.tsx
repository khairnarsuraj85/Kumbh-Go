import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { WelcomeAuthScreen } from '../src/features/auth/screens/WelcomeAuthScreen';
import { LanguageProvider } from '../src/core/i18n/LanguageProvider';
import { ThemeProvider } from '../src/core/theme/ThemeProvider';
import { Button } from '../src/shared/components/Kit';

jest.mock('../src/app/providers/SessionProvider', () => ({
  useSession: () => ({ signIn: jest.fn() }),
}));

test('welcome business type selection exposes every partner type consistently', async () => {
  let tree!: Renderer.ReactTestRenderer;
  await act(async () => {
    tree = Renderer.create(
      <LanguageProvider>
        <ThemeProvider>
          <WelcomeAuthScreen />
        </ThemeProvider>
      </LanguageProvider>,
    );
  });
  const press = async (title: string) => {
    await act(async () => {
      tree.root.findAllByType(Button).find(button => button.props.title === title)!.props.onPress();
    });
  };

  await press('Get started');
  await press('Continue');
  const roleChoices = tree.root.findAll(
    node =>
      node.props.accessibilityRole === 'radio' &&
      typeof node.props.onPress === 'function',
  );
  expect([...new Set(roleChoices.map(choice => choice.props.accessibilityLabel))]).toEqual([
    'Auto rickshaw',
    'Cab / taxi',
    'Hotel / stay',
    'Restaurant',
    'Parking',
    'Bus operator',
    'Tour guide',
    'Other service',
  ]);
  expect(roleChoices.every(choice => choice.props.accessibilityState.checked !== undefined)).toBe(true);
  await act(async () => {
    roleChoices.find(choice => choice.props.accessibilityLabel === 'Cab / taxi')!.props.onPress();
  });
  await press('Continue');
  expect(tree.root.findAllByType(Button).some(button => button.props.title === 'Sign in')).toBe(true);
  expect(tree.root.findAllByType(Button).some(button => button.props.title === 'New here? Create account')).toBe(true);
  await press('New here? Create account');
  expect(tree.root.findAllByType(Button).some(button => button.props.title === 'Create account')).toBe(true);
  await act(async () => tree.unmount());
});
