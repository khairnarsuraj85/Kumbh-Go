import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { login } from '../api/auth-api';
import { request, setSessionTokens } from '../../../core/api/api-client';
import { SessionPayload } from '../../../core/types/api';
import { radii, spacing, typography } from '../../../core/theme/theme';
import { useAppTheme } from '../../../core/theme/ThemeProvider';
import { Screen } from '../../../shared/components/Screen';
import { ScreenHeader } from '../../../shared/components/ScreenHeader';
import { PrimaryButton } from '../../../shared/components/PrimaryButton';
import { StateMessage } from '../../../shared/components/StateMessage';
import { usePartnerSession } from '../../../app/providers/PartnerSessionProvider';

export function AuthScreen() {
  const { colors } = useAppTheme();
  const styles = makeStyles(colors);
  const { signIn } = usePartnerSession();
  const [registering, setRegistering] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setMessage('');
    try {
      const result = registering
        ? await request<SessionPayload>('/auth/register', {
            method: 'POST',
            body: JSON.stringify({
              name,
              phone,
              password,
              language: 'en-IN',
              account_type: 'business_owner',
            }),
          })
        : await login({ phone, password });
      if (registering) {
        await setSessionTokens(
          result.data.access_token,
          result.data.refresh_token ?? null,
        );
      }
      signIn(result.data.user);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Authentication is unavailable.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <ScreenHeader
        eyebrow="KUMBHGOPARTNER"
        title={registering ? 'Create your partner account' : 'Welcome back'}
        subtitle="Manage an approved business through the shared KumbhGo API."
      />
      <View style={styles.form}>
        {registering && (
          <TextInput
            accessibilityLabel="Owner name"
            placeholder="Owner name"
            value={name}
            onChangeText={setName}
            style={styles.input}
          />
        )}
        <TextInput
          accessibilityLabel="Phone number"
          placeholder="Phone number"
          keyboardType="phone-pad"
          value={phone}
          onChangeText={setPhone}
          style={styles.input}
        />
        <TextInput
          accessibilityLabel="Password"
          placeholder="Password"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          style={styles.input}
        />
        <PrimaryButton
          title={registering ? 'Create account' : 'Sign in'}
          onPress={submit}
          busy={busy}
        />
        {message ? (
          <StateMessage title="Authentication" message={message} />
        ) : null}
        <Text
          style={styles.switch}
          onPress={() => {
            setRegistering(value => !value);
            setMessage('');
          }}
        >
          {registering
            ? 'Already have an account? Sign in'
            : 'New partner? Create an account'}
        </Text>
      </View>
    </Screen>
  );
}

const makeStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
  StyleSheet.create({
    form: { gap: spacing.md },
    input: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.sm,
      borderWidth: 1,
      color: colors.ink,
      fontFamily: 'PlusJakartaSans-Regular',
      fontSize: 16,
      minHeight: 50,
      paddingHorizontal: spacing.md,
    },
    switch: {
      ...typography.body,
      color: colors.primary,
      fontFamily: 'PlusJakartaSans-Bold',
      paddingVertical: spacing.sm,
      textAlign: 'center',
    },
  });
