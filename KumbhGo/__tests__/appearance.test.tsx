import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import {
  ThemeProvider,
  THEME_STORAGE_KEY,
  useAppTheme,
} from '../src/core/theme/ThemeProvider';
import { darkPalette, lightPalette } from '../src/core/theme/theme';
import { Page } from '../src/shared/components/Kit';
let mockSystem: 'light' | 'dark' = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockSystem,
}));
let current!: ReturnType<typeof useAppTheme>;
function Probe() {
  current = useAppTheme();
  return <Text>{current.scheme}</Text>;
}
beforeEach(() => {
  jest.clearAllMocks();
  mockSystem = 'light';
  (AsyncStorage.getItem as jest.Mock).mockResolvedValue(null);
  (AsyncStorage.setItem as jest.Mock).mockResolvedValue(undefined);
});
test('restores the saved theme and persists a new choice without replacing content', async () => {
  (AsyncStorage.getItem as jest.Mock).mockResolvedValue('dark');
  let tree!: Renderer.ReactTestRenderer;
  await act(async () => {
    tree = Renderer.create(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
  });
  expect(current.scheme).toBe('dark');
  expect(current.palette.bg).toBe(darkPalette.bg);
  await act(async () => current.setMode('light'));
  expect(current.scheme).toBe('light');
  expect(AsyncStorage.setItem).toHaveBeenLastCalledWith(
    THEME_STORAGE_KEY,
    'light',
  );
  await act(async () => tree.unmount());
});
test('Default reacts to system changes; an explicit choice stays fixed', async () => {
  let tree!: Renderer.ReactTestRenderer;
  const render = () => (
    <ThemeProvider>
      <Probe />
    </ThemeProvider>
  );
  await act(async () => {
    tree = Renderer.create(render());
  });
  mockSystem = 'dark';
  await act(async () => tree.update(render()));
  expect(current.scheme).toBe('dark');
  await act(async () => current.setMode('light'));
  expect(current.scheme).toBe('light');
  await act(async () => current.setMode('default'));
  expect(current.scheme).toBe('dark');
  await act(async () => tree.unmount());
});
test('a late storage read cannot overwrite a new user choice', async () => {
  let restore!: (value: string) => void;
  (AsyncStorage.getItem as jest.Mock).mockReturnValue(
    new Promise(resolve => {
      restore = resolve;
    }),
  );
  let tree!: Renderer.ReactTestRenderer;
  await act(async () => {
    tree = Renderer.create(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
  });
  await act(async () => current.setMode('light'));
  await act(async () => restore('dark'));
  expect(current.mode).toBe('light');
  await act(async () => tree.unmount());
});
test('storage failure keeps the chosen colors and shows a retry message', async () => {
  (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(
    new Error('disk unavailable'),
  );
  let tree!: Renderer.ReactTestRenderer;
  await act(async () => {
    tree = Renderer.create(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
  });
  await act(async () => current.setMode('dark'));
  expect(current.scheme).toBe('dark');
  expect(current.error).toContain('could not be saved');
  await act(async () => current.setMode('dark'));
  expect(current.error).toBe('');
  await act(async () => tree.unmount());
});
test.each([
  {
    label: 'gesture navigation',
    insets: { top: 24, bottom: 24, left: 0, right: 0 },
    tab: undefined,
    expectedBottom: 52,
  },
  {
    label: 'three button navigation',
    insets: { top: 24, bottom: 48, left: 0, right: 0 },
    tab: undefined,
    expectedBottom: 76,
  },
  {
    label: 'landscape cutout',
    insets: { top: 0, bottom: 24, left: 44, right: 12 },
    tab: undefined,
    expectedBottom: 52,
  },
  {
    label: 'tabs consume bottom inset once',
    insets: { top: 40, bottom: 24, left: 0, right: 0 },
    tab: 84,
    expectedBottom: 28,
  },
])('$label protects content', async ({ insets, tab, expectedBottom }) => {
  (useSafeAreaInsets as jest.Mock).mockReturnValue(insets);
  let tree!: Renderer.ReactTestRenderer;
  await act(async () => {
    tree = Renderer.create(
      <ThemeProvider>
        <BottomTabBarHeightContext.Provider value={tab}>
          <Page>
            <Text>Last action</Text>
          </Page>
        </BottomTabBarHeightContext.Provider>
      </ThemeProvider>,
    );
  });
  const page = tree.root
    .findAllByType(View)
    .find(node => node.props.testID === 'safe-page')!;
  expect(StyleSheet.flatten(page.props.style)).toMatchObject({
    paddingTop: insets.top,
    paddingLeft: insets.left,
    paddingRight: insets.right,
  });
  const scroll = tree.root.findAll(
    node => node.props.testID === 'page-scroll',
  )[0];
  expect(
    StyleSheet.flatten(scroll.props.contentContainerStyle).paddingBottom,
  ).toBe(expectedBottom);
  await act(async () => tree.unmount());
});
function luminance(hex: string) {
  const rgb = hex
    .slice(1)
    .match(/../g)!
    .map(c => parseInt(c, 16) / 255)
    .map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}
test.each([lightPalette, darkPalette])(
  'body and button text meet 4.5:1 contrast',
  palette => {
    for (const [textColor, background] of [
      [palette.ink, palette.bg],
      [palette.muted, palette.surface],
      [palette.onPrimary, palette.orange],
      [palette.onHero, palette.hero],
    ]) {
      const values = [luminance(textColor), luminance(background)].sort(
        (a, b) => b - a,
      );
      expect((values[0] + 0.05) / (values[1] + 0.05)).toBeGreaterThanOrEqual(
        4.5,
      );
    }
  },
);
