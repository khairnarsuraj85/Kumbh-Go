import { BrandLogo } from '../../../shared/components/BrandLogo';
import { AppearanceControl } from '../../../shared/components/AppearanceSettings';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ShieldCheck } from 'lucide-react-native';
import { request, setSessionTokens } from '../../../core/api/api-client';
import { SessionPayload } from '../../../core/types/api';
import { useSession } from '../../../app/providers/SessionProvider';
import {
  Page,
  Heading,
  Button,
  Choice,
  Field,
  Message,
  useKit,
} from '../../../shared/components/Kit';
export function WelcomeAuthScreen() {
  const { palette, ui } = useKit();

  const { signIn } = useSession();
  const [step, setStep] = useState<'welcome' | 'language' | 'role' | 'auth'>(
    'welcome',
  );
  const [language, setLanguage] = useState('en-IN');
  const [role, setRole] = useState('HOTEL');
  const [register, setRegister] = useState(false);
  const [otp, setOtp] = useState(false);
  const [challenge, setChallenge] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const partner = false;
  async function submit() {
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
      setError(e instanceof Error ? e.message : 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  }
  if (step === 'welcome')
    return (
      <Page>
        <View style={[ui.row, ui.wrap]}>
          <View style={ui.brandHeading}>
            <Text style={ui.eyebrow}>
              {partner ? 'KUMBHGO PARTNER' : 'KUMBHGO'}
            </Text>
            <Text style={ui.body}>Nashik · Trimbakeshwar</Text>
          </View>
          <AppearanceControl />
        </View>
        <View style={[ui.card, ui.brandHero]}>
          <BrandLogo size={164} />
          <Text style={ui.eyebrow}>YOUR NASHIK COMPANION</Text>
        </View>
        <Heading
          title={
            partner
              ? 'Your business.\nOur shared journey.'
              : 'Your Kumbh.\nYour way.'
          }
          subtitle={
            partner
              ? 'Welcome pilgrims. Manage your service and bookings in one place.'
              : 'Sacred places, local essentials and a simpler pilgrimage.'
          }
        />
        <Button title="Get started" onPress={() => setStep('language')} />
        <View style={ui.row}>
          <ShieldCheck color={palette.green} />
          <Text style={ui.body}>Made for the journey ahead.</Text>
        </View>
      </Page>
    );
  if (step === 'language')
    return (
      <Page back={() => setStep('welcome')}>
        <Heading
          eyebrow="MAKE YOURSELF AT HOME"
          title="Choose your language"
          subtitle="अपनी भाषा चुनें • तुमची भाषा निवडा"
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
            onPress={() => setLanguage(value)}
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
      <Page back={() => setStep('language')}>
        <Heading
          eyebrow="PARTNER WITH KUMBHGO"
          title="What do you offer?"
          subtitle="Your workspace and verification requirements will match your service."
        />
        {[
          ['HOTEL', 'Hotel / stay'],
          ['RESTAURANT', 'Restaurant'],
          ['AUTO_RICKSHAW', 'Auto rickshaw'],
          ['CAB', 'Cab'],
          ['PARKING', 'Parking'],
          ['BUS', 'Bus operator'],
          ['OTHER', 'Other service'],
        ].map(([value, label]) => (
          <Choice
            key={value}
            label={label}
            selected={role === value}
            onPress={() => setRole(value)}
          />
        ))}
        <Button title="Continue" onPress={() => setStep('auth')} />
      </Page>
    );
  return (
    <Page
      back={() => {
        setStep(partner ? 'role' : 'language');
        setError('');
      }}
    >
      <Heading
        eyebrow={partner ? 'KUMBHGO PARTNER' : 'KUMBHGO'}
        title={register ? 'Start your journey' : 'Welcome back'}
        subtitle={
          register
            ? 'Create an account to save your plans and keep everything together.'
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
            We will send a code if phone verification is enabled. Existing
            accounts only.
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
