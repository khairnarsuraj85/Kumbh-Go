import React from 'react';
import { ActivityIndicator } from 'react-native';
import { useSession } from '../app/providers/SessionProvider';
import {
  PartnerWorkspaceProvider,
  useWorkspace,
} from '../app/providers/PartnerWorkspaceProvider';
import { WelcomeAuthScreen } from '../features/auth/screens/WelcomeAuthScreen';
import { PartnerOnboardingScreen } from '../features/onboarding/screens/PartnerOnboardingScreen';
import { PartnerTabs } from './PartnerTabs';
import {
  Page,
  Heading,
  Button,
  Message,
  useKit,
} from '../shared/components/Kit';
function Workspace() {
  const { palette } = useKit();

  const { profile, loading, error, refresh } = useWorkspace();
  if (loading)
    return (
      <Page>
        <ActivityIndicator color={palette.orange} />
      </Page>
    );
  if (error)
    return (
      <Page>
        <Heading title="Let’s reconnect" />
        <Message text={error} />
        <Button title="Retry" onPress={refresh} />
      </Page>
    );
  return profile?.access.allowed ? (
    <PartnerTabs />
  ) : (
    <PartnerOnboardingScreen />
  );
}
export function RootNavigation() {
  const { palette } = useKit();

  const { user, ready, error, retry } = useSession();
  if (!ready)
    return (
      <Page>
        <ActivityIndicator color={palette.orange} />
      </Page>
    );
  if (error)
    return (
      <Page>
        <Heading title="Let’s reconnect" />
        <Message text={error} />
        <Button title="Retry" onPress={retry} />
      </Page>
    );
  return user ? (
    <PartnerWorkspaceProvider>
      <Workspace />
    </PartnerWorkspaceProvider>
  ) : (
    <WelcomeAuthScreen />
  );
}
