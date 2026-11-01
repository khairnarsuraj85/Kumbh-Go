import React, { useCallback, useEffect, useState } from 'react';
import { BackHandler, StyleSheet, Text, View } from 'react-native';
import { ShieldCheck } from 'lucide-react-native';
import { PUBLIC_CONFIG } from '../../../core/config/public-config';
import { setSessionTokens } from '../../../core/api/api-client';
import {
  loginUser,
  registerUser,
  sendOtp,
  verifyOtp,
} from '../api/auth-api';
import { updateProfile } from '../../profile/api/profile-api';
import { useSession } from '../../../app/providers/SessionProvider';
import { useLanguage } from '../../../app/providers/LanguageProvider';
import { BrandLogo } from '../../../shared/components/BrandLogo';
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

type OnboardingStep = 'welcome' | 'language' | 'auth';

const styles = StyleSheet.create({
  welcomeScene: { position: 'absolute', right: -48, top: 14, opacity: 0.74 },
  welcomeHeroTitle: { maxWidth: '77%' },
  welcomeHeroCopy: { maxWidth: '76%' },
});

export function WelcomeAuthScreen() {
  const { palette, ui } = useKit();
  const { signIn } = useSession();
  const { language, setLanguage, t } = useLanguage();
  const [step, setStep] = useState<OnboardingStep>('welcome');
  const [register, setRegister] = useState(false);
  const [otp, setOtp] = useState(false);
  const [challenge, setChallenge] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const back = useCallback(() => {
    setError('');
    setStep(current => (current === 'auth' ? 'language' : 'welcome'));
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
    // Development-only shortcut: keep the real login flow below for normal builds.
    if (
      __DEV__ &&
      PUBLIC_CONFIG.environment === 'development' &&
      !register &&
      !otp
    ) {
      setError('');
      signIn({
        id: 'development-user',
        name: 'Development User',
        phone: phone.trim() || '+910000000000',
        email: null,
        language,
        role: 'user',
      });
      return;
    }

    setBusy(true);
    setError('');
    try {
      if (!/^\+?[1-9][0-9]{9,14}$/.test(phone.trim()))
        throw new Error(t('Enter your phone number with country code.'));
      if (otp && !challenge) {
        const sent = await sendOtp(phone.trim());
        setChallenge(sent.data.challenge_id);
        return;
      }
      if (otp && !/^\d{6}$/.test(code))
        throw new Error(t('Enter the 6-digit verification code.'));
      if (register && (!name.trim() || password.length < 12))
        throw new Error(
          t('Enter your name and a password of at least 12 characters.'),
        );

      const result = otp
        ? await verifyOtp({ phone: phone.trim(), challenge_id: challenge, code })
        : register
          ? await registerUser({
              name: name.trim(),
              phone: phone.trim(),
              password,
              language,
            })
          : await loginUser({ phone: phone.trim(), password });
      if (result.data.user.role.toLowerCase() !== 'user')
        throw new Error(t('Use the KumbhGo Partner app for this account.'));

      await setSessionTokens(
        result.data.access_token,
        result.data.refresh_token ?? null,
      );
      let signedInUser = result.data.user;
      if (signedInUser.language !== language) {
        try {
          signedInUser = (await updateProfile({ language })).data;
        } catch {
          // Preserve the selected language locally if syncing the profile fails.
        }
      }
      signIn(signedInUser);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Sign in failed.'));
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
              <Text style={ui.eyebrow}>{t('KUMBHGO')}</Text>
              <Text style={ui.body}>{t('Nashik · Trimbakeshwar')}</Text>
            </View>
          </View>
          <View style={ui.welcomeHero}>
            <View style={styles.welcomeScene}>
              <SacredMotionScene size={225} />
            </View>
            <Text style={[ui.eyebrow, ui.inverse]}>
              {t('YOUR NASHIK COMPANION')}
            </Text>
            <View style={ui.grow}>
              <Text accessibilityRole="header" style={[ui.welcomeHeroTitle, styles.welcomeHeroTitle]}>
                {t('Your Kumbh,\nyour way.')}
              </Text>
              <Text style={[ui.body, ui.welcomeHeroCopy, styles.welcomeHeroCopy]}>
                {t(
                  'Sacred places, local essentials and a simpler pilgrimage.',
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
          <Button title={t('Get started')} onPress={() => setStep('language')} />
        </View>
      </Page>
    );

  if (step === 'language')
    return (
      <Page withoutTabs back={back}>
        <Heading
          eyebrow={t('MAKE YOURSELF AT HOME')}
          title={t('Choose your language')}
          subtitle={t('Choose the language you are most comfortable with.')}
        />
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={t('Choose your language')}
          style={ui.headingGroup}
        >
          {[
            ['en-IN', 'English'],
            ['hi-IN', 'हिन्दी'],
            ['mr-IN', 'मराठी'],
          ].map(([value, label]) => (
            <Choice
              key={value}
              label={t(label)}
              selected={language === value}
              fullWidth
              onPress={() => setLanguage(value as typeof language)}
            />
          ))}
        </View>
        <Button title={t('Continue')} onPress={() => setStep('auth')} />
      </Page>
    );

  return (
    <Page withoutTabs back={back}>
      <Heading
        eyebrow={t('KUMBHGO')}
        title={register ? t('Start your journey') : t('Welcome back')}
        subtitle={
          register
            ? t('Create an account to save your plans and keep everything together.')
            : t('Your journey continues here.')
        }
      />
      {register && (
        <Field
          label={t('Full name')}
          autoCapitalize="words"
          value={name}
          onChangeText={setName}
        />
      )}
      <Field
        label={t('Phone number')}
        keyboardType="phone-pad"
        placeholder="+91"
        value={phone}
        onChangeText={setPhone}
      />
      {otp ? (
        challenge ? (
          <Field
            label={t('Verification code')}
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
          label={register ? t('Password (12+ characters)') : t('Password')}
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />
      )}
      <Message text={error} />
      <Button
        title={
          otp
            ? challenge
              ? t('Verify and sign in')
              : t('Send code')
            : register
              ? t('Create account')
              : t('Sign in')
        }
        busy={busy}
        onPress={submit}
      />
      <Button
        quiet
        title={
          register
            ? t('Already registered? Sign in')
            : t('New here? Create account')
        }
        onPress={() => {
          setRegister(!register);
          setOtp(false);
          setChallenge('');
          setError('');
        }}
      />
      {!register && (
        <Button
          quiet
          title={otp ? t('Use password instead') : t('Sign in with a code')}
          onPress={() => {
            setOtp(!otp);
            setChallenge('');
            setCode('');
            setError('');
          }}
        />
      )}
    </Page>
  );
}
