import * as Sentry from '@sentry/react-native';
import React from 'react';
import Renderer, {act} from 'react-test-renderer';
import {Text} from 'react-native';
import {AppErrorBoundary} from '../src/shared/components/AppErrorBoundary';

function Broken(): React.ReactElement {
  throw new Error('private render details');
}

test('shows a safe recovery screen and reports a redacted render failure', () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  let tree!: Renderer.ReactTestRenderer;
  act(() => {
    tree = Renderer.create(
      <AppErrorBoundary>
        <Broken />
      </AppErrorBoundary>,
    );
  });
  expect(tree.root.findAllByType(Text).some(node => node.props.children === 'Try again')).toBe(true);
  expect(Sentry.captureException).toHaveBeenCalledWith(
    expect.objectContaining({message: 'Partner application render failed.'}),
  );
  expect(JSON.stringify((Sentry.captureException as jest.Mock).mock.calls)).not.toContain(
    'private render details',
  );
  consoleError.mockRestore();
});
