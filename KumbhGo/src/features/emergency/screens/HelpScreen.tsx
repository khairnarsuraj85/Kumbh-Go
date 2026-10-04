import React, { useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { LifeBuoy } from 'lucide-react-native';
import { useLanguage } from '../../../app/providers/LanguageProvider';
import { RootNavigation } from '../../../navigation/root-types';
import {
  EmergencyContact,
  listEmergencyServices,
} from '../api/emergency-api';
import {
  Page,
  Heading,
  Button,
  Tile,
  Message,
  useKit,
} from '../../../shared/components/Kit';

const nationalEmergencyContact: EmergencyContact = {
  id: 'national-emergency-112',
  name: 'India emergency number · 112',
  phone: '112',
  address: 'Police, fire, medical and other emergency assistance.',
};

export function HelpScreen() {
  const { ui } = useKit();
  const { t } = useLanguage();

  const nav = useNavigation<RootNavigation>();
  const [items, setItems] = useState<EmergencyContact[]>([]);
  const [error, setError] = useState('');
  const load = async () => {
    try {
      const result = await listEmergencyServices();
      setItems(Array.isArray(result.data) ? result.data : []);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load contacts.');
    }
  };
  useEffect(() => {
    load();
  }, []);
  const hasNationalNumber = items.some(
    item => item.phone.replace(/\D/g, '') === nationalEmergencyContact.phone,
  );
  const contacts = hasNationalNumber
    ? items
    : [...items, nationalEmergencyContact];
  return (
    <Page>
      <Heading
        eyebrow={t('HERE WHEN YOU NEED US')}
        title={t('Help & support')}
        subtitle={t('Find published contacts and reconnect with what matters.')}
      />
      <Tile
        icon={LifeBuoy}
        title={t('Lost & found')}
        description={t('Browse reports or report a lost or found item.')}
        onPress={() => nav.navigate('LostFound')}
      />
      <Message text={error} />
      {contacts.map(item => (
        <View key={item.id} style={ui.card}>
          <Text style={ui.heading}>
            {item.id === nationalEmergencyContact.id
              ? t(item.name)
              : item.name}
          </Text>
          <Text style={ui.body}>
            {item.id === nationalEmergencyContact.id
              ? t(item.address)
              : item.address}
          </Text>
          <Button
            title={t('Call {phone}', { phone: item.phone })}
            onPress={() => {
              const phone = item.phone.replace(/[^\d+]/g, '');
              if (!/^\+?\d{3,15}$/.test(phone)) {
                setError(t('This contact has an invalid phone number.'));
                return;
              }
              Linking.openURL('tel:' + phone).catch(() =>
                setError(t('Unable to open the dialler.')),
              );
            }}
          />
        </View>
      ))}
      <Button quiet title={t('Refresh contacts')} onPress={load} />
    </Page>
  );
}
