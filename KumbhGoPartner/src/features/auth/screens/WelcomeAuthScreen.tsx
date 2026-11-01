import { BrandLogo } from '../../../shared/components/BrandLogo';
import React, { useCallback, useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  BedDouble,
  Bus,
  Car,
  CheckCircle2,
  Compass,
  ParkingCircle,
  ShieldCheck,
  Store,
  Utensils,
  type LucideIcon,
} from 'lucide-react-native';
import { request, setSessionTokens } from '../../../core/api/api-client';
import { PUBLIC_CONFIG } from '../../../core/config/public-config';
import { createDevelopmentPartnerUser } from '../../../core/config/development-preview';
import { SessionPayload } from '../../../core/types/api';
import type { PartnerType } from '../../onboarding/types/partner';
import { capturePartnerFailure } from '../../../core/monitoring';
import { useSession } from '../../../app/providers/SessionProvider';
import { useLanguage } from '../../../core/i18n/LanguageProvider';
import type { Language } from '../../../core/i18n/LanguageProvider';
import {
  Page,
  Heading,
  Button,
  Choice,
  Field,
  Message,
  useKit,
} from '../../../shared/components/Kit';
import { SacredMotionScene } from '../../../shared/components/SacredMotionScene';

const businessTypes: Array<{
  type: PartnerType;
  title: string;
  description: string;
  Icon: LucideIcon;
}> = [
  { type: 'AUTO_RICKSHAW', title: 'Auto rickshaw', description: 'Local rides', Icon: Car },
  { type: 'CAB', title: 'Cab / taxi', description: 'Private journeys', Icon: Car },
  { type: 'HOTEL', title: 'Hotel / stay', description: 'Rooms and stays', Icon: BedDouble },
  { type: 'RESTAURANT', title: 'Restaurant', description: 'Meals and pickup', Icon: Utensils },
  { type: 'PARKING', title: 'Parking', description: 'Parking spaces', Icon: ParkingCircle },
  { type: 'BUS', title: 'Bus operator', description: 'Routes and trips', Icon: Bus },
  { type: 'TOUR_GUIDE', title: 'Tour guide', description: 'Local experiences', Icon: Compass },
  { type: 'OTHER', title: 'Other service', description: 'Local services', Icon: Store },
];

const styles = StyleSheet.create({
  welcomeScene: { position: 'absolute', right: -44, top: 14, opacity: 0.74 },
  welcomeHeroTitle: { maxWidth: '78%' },
  welcomeHeroCopy: { maxWidth: '76%' },
  roleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  roleCard: {
    width: '47.5%',
    minHeight: 126,
    borderWidth: 1,
    borderRadius: 18,
    padding: 13,
    justifyContent: 'space-between',
  },
  roleCardPressed: { opacity: 0.88, transform: [{ scale: 0.985 }] },
  roleCardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  roleIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
  },
  roleTitle: { fontFamily: 'PlusJakartaSans-SemiBold', fontSize: 14, lineHeight: 19 },
  roleDescription: { fontFamily: 'PlusJakartaSans-Regular', fontSize: 12, lineHeight: 17 },
});

function BusinessTypeChoice({
  title,
  description,
  Icon,
  selected,
  onPress,
}: (typeof businessTypes)[number] & { selected: boolean; onPress: () => void }) {
  const { palette } = useKit();
  const { t } = useLanguage();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={t(title)}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.roleCard,
        {
          backgroundColor: selected ? palette.light : palette.surface,
          borderColor: selected ? palette.orange : palette.line,
        },
        pressed && styles.roleCardPressed,
      ]}
    >
      <View style={styles.roleCardTop}>
        <View style={[styles.roleIcon, { backgroundColor: selected ? palette.orange : palette.light }]}>
          <Icon color={selected ? palette.onPrimary : palette.orange} size={20} />
        </View>
        {selected ? <CheckCircle2 color={palette.orange} size={19} /> : null}
      </View>
      <View>
        <Text style={[styles.roleTitle, { color: palette.ink }]}>{t(title)}</Text>
        <Text style={[styles.roleDescription, { color: palette.muted }]}>{t(description)}</Text>
      </View>
    </Pressable>
  );
}

export function WelcomeAuthScreen() {
  const { palette, ui } = useKit();

  const { signIn } = useSession();
  const [step, setStep] = useState<'welcome' | 'language' | 'role' | 'auth'>(
    'welcome',
  );
  const { language, setLanguage, t } = useLanguage();
  const [role, setRole] = useState<PartnerType>('AUTO_RICKSHAW');
  const [register, setRegister] = useState(false);
  const [otp, setOtp] = useState(false);
  const [challenge, setChallenge] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const partner = true;

  const back = useCallback(() => {
    setError('');
    setStep(current => {
      switch (current) {
        case 'auth':
          return 'role';
        case 'role':
          return 'language';
        case 'language':
          return 'welcome';
        default:
          return current;
      }
    });
  }, []);

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (step === 'welcome') return false;
        back();
        return true;
      },
    );
    return () => subscription.remove();
  }, [back, step]);

  async function submit() {
    // Development preview only; keep real authentication available for other flows.
    if (
      __DEV__ &&
      PUBLIC_CONFIG.environment === 'development' &&
      !register &&
      !otp &&
      !phone.trim() &&
      !password
    ) {
      setError('');
      await AsyncStorage.setItem('partner_type', role);
      signIn(createDevelopmentPartnerUser(role as PartnerType));
      return;
    }

    setBusy(true);
    setError('');
    try {
      if (!/^\+?[1-9][0-9]{9,14}$/.test(phone.trim()))
        throw new Error('Enter your phone number with country code.');
      if (otp && !challenge) {
        const sent = await request<{ challenge_id: string }>('/auth/otp/send', {
          method: 'POST',
          body: JSON.stringify({ phone: phone.trim() }),
        });
        setChallenge(sent.data.challenge_id);
        return;
      }
      if (register && (!name.trim() || password.length < 12))
        throw new Error(
          'Enter your name and a password of at least 12 characters.',
        );
      const payload = otp
        ? { phone: phone.trim(), challenge_id: challenge, code }
        : register
          ? {
              name: name.trim(),
              phone: phone.trim(),
              password,
              language,
              account_type: partner ? 'business_owner' : 'user',
            }
          : { phone: phone.trim(), password };
      const result = await request<SessionPayload>(
        otp ? '/auth/otp/verify' : register ? '/auth/register' : '/auth/login',
        { method: 'POST', body: JSON.stringify(payload) },
      );
      if (
        partner &&
        !['business_owner', 'driver', 'admin', 'super_admin'].includes(
          result.data.user.role,
        )
      )
        throw new Error('Use a partner account to sign in here.');
      await setSessionTokens(
        result.data.access_token,
        result.data.refresh_token ?? null,
      );
      await Promise.all([
        AsyncStorage.setItem('language', language),
        AsyncStorage.setItem('partner_type', role),
      ]);
      signIn(result.data.user);
    } catch (e) {
      capturePartnerFailure('partner', 'authentication', e);
      setError(e instanceof Error ? e.message : 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  }
  if (step === 'welcome')
    return (
      <Page withoutTabs>
        <View style={ui.welcomeContent}>
          <View style={ui.welcomeBrand}>
            <BrandLogo size={58} />
            <View style={ui.welcomeBrandText}>
              <Text style={ui.eyebrow}>{t('KUMBHGO PARTNER')}</Text>
              <Text style={ui.body}>{t('Nashik · Trimbakeshwar')}</Text>
            </View>
          </View>
          <View style={ui.welcomeHero}>
            <View style={styles.welcomeScene}>
              <SacredMotionScene partner size={220} />
            </View>
            <Text style={[ui.eyebrow, ui.inverse]}>
              {t('PARTNER WITH KUMBHGO')}
            </Text>
            <View style={ui.grow}>
              <Text accessibilityRole="header" style={[ui.welcomeHeroTitle, styles.welcomeHeroTitle]}>
                {t('Your business.\nOur shared journey.')}
              </Text>
              <Text style={[ui.body, ui.welcomeHeroCopy, styles.welcomeHeroCopy]}>
                {t(
                  'Welcome pilgrims. Manage your service and bookings in one place.',
                )}
              </Text>
            </View>
            <View style={ui.welcomeFooter}>
              <ShieldCheck color={palette.onHero} size={22} />
              <Text style={[ui.body, ui.welcomeHeroCopy]}>
                {t('Made for the journey ahead.')}
              </Text>
            </View>
          </View>
          <Button title="Get started" onPress={() => setStep('language')} />
        </View>
      </Page>
    );
  if (step === 'language')
    return (
      <Page withoutTabs back={back}>
        <Heading
          eyebrow="MAKE YOURSELF AT HOME"
          title="Choose your language"
          subtitle="Choose the language you are most comfortable with."
        />
        {[
          ['en-IN', 'English'],
          ['hi-IN', 'हिन्दी'],
          ['mr-IN', 'मराठी'],
        ].map(([value, label]) => (
          <Choice
            key={value}
            label={label}
            selected={language === value}
            fullWidth
            onPress={() => {
              setLanguage(value as Language);
            }}
          />
        ))}
        <Button
          title="Continue"
          onPress={() => setStep(partner ? 'role' : 'auth')}
        />
      </Page>
    );
  if (step === 'role')
    return (
      <Page withoutTabs back={back}>
        <Heading
          eyebrow="PARTNER WITH KUMBHGO"
          title="Choose your business type"
          subtitle="One partner account supports your service, property, or business."
        />
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={t('Choose your business type')}
          style={ui.headingGroup}
        >
          <View style={styles.roleGrid}>
            {businessTypes.map(item => (
              <BusinessTypeChoice
                key={item.type}
                {...item}
                selected={role === item.type}
                onPress={() => setRole(item.type)}
              />
            ))}
          </View>
        </View>
        <Button title="Continue" onPress={() => setStep('auth')} />
      </Page>
    );
  return (
    <Page withoutTabs back={back}>
      <Heading
        eyebrow={t(partner ? 'KUMBHGO PARTNER' : 'KUMBHGO')}
        title={register ? 'Start your journey' : 'Welcome back'}
        subtitle={
          register
              ? 'Create a KumbhGo partner account and submit your business for verification.'
            : 'Your journey continues here.'
        }
      />
      {register && (
        <Field
          label="Full name"
          autoCapitalize="words"
          value={name}
          onChangeText={setName}
        />
      )}
      <Field
        label="Phone number"
        keyboardType="phone-pad"
        placeholder="+91"
        value={phone}
        onChangeText={setPhone}
      />
      {otp ? (
        challenge ? (
          <Field
            label="Verification code"
            keyboardType="number-pad"
            maxLength={6}
            value={code}
            onChangeText={setCode}
          />
        ) : (
          <Text style={ui.body}>
            {t(
              'We will send a code if phone verification is enabled. Existing accounts only.',
            )}
          </Text>
        )
      ) : (
        <Field
          label={register ? 'Password (12+ characters)' : 'Password'}
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />
      )}
      <Message text={error} />
      {!register &&
        !otp &&
        __DEV__ &&
        PUBLIC_CONFIG.environment === 'development' && (
          <Text style={ui.caption}>
            {t(
              'Leave phone and password blank to open the sample partner workspace.',
            )}
          </Text>
        )}
      <Button
        title={
          otp
            ? challenge
              ? 'Verify and sign in'
              : 'Send code'
            : register
              ? 'Create account'
              : 'Sign in'
        }
        busy={busy}
        onPress={submit}
      />
      <Button
        quiet
        title={
          register ? 'Already registered? Sign in' : 'New here? Create account'
        }
        onPress={() => {
          setRegister(!register);
          setOtp(false);
          setError('');
        }}
      />
      {!register && (
        <Button
          quiet
          title={otp ? 'Use password instead' : 'Sign in with a code'}
          onPress={() => {
            setOtp(!otp);
            setChallenge('');
            setError('');
          }}
        />
      )}
    </Page>
  );
}
