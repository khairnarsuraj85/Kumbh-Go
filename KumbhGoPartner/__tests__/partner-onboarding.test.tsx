import { ThemeProvider } from '../src/core/theme/ThemeProvider';
import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { PartnerOnboardingScreen } from '../src/features/onboarding/screens/PartnerOnboardingScreen';
import { Button, Choice, Field } from '../src/shared/components/Kit';
import { request } from '../src/core/api/api-client';
const mockRoles = [
  'HOTEL',
  'RESTAURANT',
  'AUTO_RICKSHAW',
  'CAB',
  'PARKING',
  'BUS',
  'OTHER',
];
const mockUpdate = jest.fn();
jest.mock('../src/core/api/api-client', () => ({ request: jest.fn() }));
jest.mock('../src/app/providers/SessionProvider', () => ({
  useSession: () => ({
    user: { name: 'Owner', phone: '+919111111111' },
    signOut: jest.fn(),
  }),
}));
jest.mock('../src/app/providers/PartnerWorkspaceProvider', () => ({
  useWorkspace: () => ({
    profile: null,
    update: mockUpdate,
    refresh: jest.fn(),
    catalog: {
      roles: mockRoles.map(type => ({
        type,
        label: type,
        category: 'example',
        fields: [
          {
            key: 'service_field',
            label: type + ' details',
            required: true,
            kind: 'text',
          },
        ],
        documents: [
          {
            key: 'identity',
            label: type + ' document',
            required: true,
            mime_types: ['application/pdf'],
          },
        ],
        features: [],
      })),
      common_fields: [
        { key: 'full_name', label: 'Full name', required: true, kind: 'text' },
      ],
      plan: { trial_days: 10, monthly_price_minor: 49900 },
    },
  }),
}));
test.each(mockRoles)(
  '%s renders backend-defined details and required documents',
  async role => {
    (request as jest.Mock).mockImplementation(
      async (_path: string, options: { body: string }) => ({
        data: { ...JSON.parse(options.body), id: 'partner-one', documents: [] },
      }),
    );
    let tree!: Renderer.ReactTestRenderer;
    await act(async () => {
      tree = Renderer.create(
        <ThemeProvider>
          <PartnerOnboardingScreen />
        </ThemeProvider>,
      );
    });
    await act(async () => {
      tree.root
        .findAllByType(Choice)
        .find(node => node.props.label === role)!
        .props.onPress();
    });
    const next = async () => {
      await act(async () => {
        await tree.root
          .findAllByType(Button)
          .find(node => node.props.title === 'Save & continue')!
          .props.onPress();
      });
    };
    await next();
    expect(tree.root.findByType(Field).props.label).toBe('Full name *');
    await next();
    expect(tree.root.findByType(Field).props.label).toBe(role + ' details *');
    await act(async () => {
      tree.root.findByType(Field).props.onChangeText('Verified details');
    });
    await next();
    expect(
      tree.root
        .findAllByType(Button)
        .some(node => node.props.title === 'Upload PDF'),
    ).toBe(true);
    expect(request).toHaveBeenLastCalledWith(
      '/partners/me',
      expect.objectContaining({
        method: 'PUT',
        body: expect.stringContaining('"partner_type":"' + role + '"'),
      }),
    );
    await act(async () => tree.unmount());
  },
);
