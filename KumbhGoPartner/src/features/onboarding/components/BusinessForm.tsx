import React, { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';
import { BusinessRegistration, registerBusiness } from '../api/onboarding-api';
import { radii, spacing } from '../../../core/theme/theme';
import { useAppTheme } from '../../../core/theme/ThemeProvider';
import { PrimaryButton } from '../../../shared/components/PrimaryButton';
import { StateMessage } from '../../../shared/components/StateMessage';

export function BusinessForm({ onRegistered }: { onRegistered: () => void }) {
  const { colors } = useAppTheme();
  const styles = makeStyles(colors);
  const [values, setValues] = useState<BusinessRegistration>({
    business_name: '',
    owner_name: '',
    category: 'restaurant',
    address: '',
    latitude: 0,
    longitude: 0,
    phone: '',
  });
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key: keyof BusinessRegistration, value: string) =>
    setValues(current => ({ ...current, [key]: value }));
  async function submit() {
    setBusy(true);
    setMessage('');
    try {
      await registerBusiness(values);
      onRegistered();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Business registration is unavailable.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <TextInput
        placeholder="Business name"
        value={values.business_name}
        onChangeText={value => set('business_name', value)}
        style={styles.input}
      />
      <TextInput
        placeholder="Owner name"
        value={values.owner_name}
        onChangeText={value => set('owner_name', value)}
        style={styles.input}
      />
      <TextInput
        placeholder="Category: restaurant, hotel, parking..."
        value={values.category}
        onChangeText={value =>
          set('category', value as BusinessRegistration['category'])
        }
        style={styles.input}
      />
      <TextInput
        placeholder="Address"
        value={values.address}
        onChangeText={value => set('address', value)}
        style={styles.input}
      />
      <TextInput
        placeholder="Latitude"
        keyboardType="decimal-pad"
        value={String(values.latitude || '')}
        onChangeText={value =>
          setValues(current => ({ ...current, latitude: Number(value) }))
        }
        style={styles.input}
      />
      <TextInput
        placeholder="Longitude"
        keyboardType="decimal-pad"
        value={String(values.longitude || '')}
        onChangeText={value =>
          setValues(current => ({ ...current, longitude: Number(value) }))
        }
        style={styles.input}
      />
      <TextInput
        placeholder="Business phone"
        keyboardType="phone-pad"
        value={values.phone}
        onChangeText={value => set('phone', value)}
        style={styles.input}
      />
      <PrimaryButton title="Submit for approval" onPress={submit} busy={busy} />
      {message ? <StateMessage title="Registration" message={message} /> : null}
    </>
  );
}

const makeStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
  StyleSheet.create({
    input: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.sm,
      borderWidth: 1,
      color: colors.ink,
      fontFamily: 'PlusJakartaSans-Regular',
      fontSize: 15,
      marginBottom: spacing.sm,
      minHeight: 50,
      paddingHorizontal: spacing.md,
    },
  });
