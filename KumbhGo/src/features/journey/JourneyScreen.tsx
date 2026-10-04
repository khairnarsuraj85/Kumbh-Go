import React, { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import {
  getJourneyOptions,
  JourneyPlan,
  listJourneyPlans,
  saveJourneyPlan,
} from './api/journey-api';
import {
  Page,
  Heading,
  Button,
  Choice,
  Message,
  useKit,
} from '../../shared/components/Kit';
import { useLanguage } from '../../app/providers/LanguageProvider';
type Preferences = JourneyPlan['preferences'];
type Plan = JourneyPlan;
const steps = ['arrival', 'transport', 'stay', 'food', 'places'];
const titles = [
  'Where will you arrive?',
  'How would you like to travel?',
  'Where would you like to stay?',
  'What food do you prefer?',
  'What would you like to explore?',
];
export function JourneyScreen() {
  const { ui } = useKit();
  const { t } = useLanguage();

  const nav = useNavigation();
  const [options, setOptions] = useState<Record<string, string[]>>({});
  const [plans, setPlans] = useState<Plan[]>([]);
  const [prefs, setPrefs] = useState<Preferences>({});
  const [id, setId] = useState<string>();
  const [step, setStep] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const load = useCallback(async () => {
    setBusy(true);
    try {
      const [choices, drafts] = await Promise.all([
        getJourneyOptions(),
        listJourneyPlans(),
      ]);
      setOptions(choices.data);
      setPlans(drafts.data);
      setMessage('');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : t('Could not load plans.'));
    } finally {
      setBusy(false);
    }
  }, [t]);
  useEffect(() => {
    load();
  }, [load]);
  const save = async () => {
    setBusy(true);
    try {
      const result = await saveJourneyPlan(prefs, id);
      setId(result.data.id);
      setMessage(
        t('Your journey preferences are saved. No bookings have been made.'),
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : t('Could not save your plan.'));
    } finally {
      setBusy(false);
    }
  };
  const key = steps[step];
  return (
    <Page back={() => (step < 0 ? nav.goBack() : setStep(step - 1))}>
      <Heading
        eyebrow={t('YOUR PILGRIMAGE, YOUR PACE')}
        title={
          step < 0
            ? t('Plan your journey')
            : step < 5
              ? t(titles[step])
              : t('Your journey at a glance')
        }
        subtitle={
          step < 0
            ? t('Bring your preferences together. You choose and book individual services when you are ready.')
            : step < 5
              ? t('Step {step} of 5 · preferences only', { step: step + 1 })
              : t('A starting point for your pilgrimage. Availability and prices are confirmed separately.')
        }
      />
      <Message text={message} />
      {step < 0 ? (
        <>
          <Button
            title={t('Start a new plan')}
            disabled={!Object.keys(options).length}
            onPress={() => {
              setPrefs({});
              setId(undefined);
              setMessage('');
              setStep(0);
            }}
          />
          {plans.map(plan => (
            <Button
              key={plan.id}
              quiet
              title={
                t('Continue · {plan}', {
                  plan: t(
                    Array.isArray(plan.preferences.arrival)
                      ? plan.preferences.arrival.join(', ')
                      : plan.preferences.arrival || 'Journey draft',
                  ),
                })
              }
              onPress={() => {
                setPrefs(plan.preferences);
                setId(plan.id);
                setMessage('');
                setStep(0);
              }}
            />
          ))}
          <Button quiet title={t('Refresh plans')} busy={busy} onPress={load} />
        </>
      ) : step < 5 ? (
        <>
          {(options[key] || []).map(value => (
            <Choice
              key={value}
              label={t(value)}
              selected={
                key === 'places'
                  ? ((prefs[key] as string[]) || []).includes(value)
                  : prefs[key] === value
              }
              onPress={() => {
                setMessage('');
                setPrefs(current => ({
                  ...current,
                  [key]:
                    key === 'places'
                      ? ((current[key] as string[]) || []).includes(value)
                        ? (current[key] as string[]).filter(v => v !== value)
                        : [...((current[key] as string[]) || []), value]
                      : value,
                }));
              }}
            />
          ))}
          <Button
            title={t('Continue')}
            disabled={
              !prefs[key] || (Array.isArray(prefs[key]) && !prefs[key].length)
            }
            onPress={() => setStep(step + 1)}
          />
        </>
      ) : (
        <>
          <View style={ui.card}>
            {steps.map(field => (
              <View key={field}>
                <Text style={ui.eyebrow}>{t(field.toUpperCase())}</Text>
                <Text style={ui.body}>
                  {Array.isArray(prefs[field])
                    ? (prefs[field] as string[]).join(', ')
                    : t(String(prefs[field] || 'Not chosen'))}
                </Text>
              </View>
            ))}
          </View>
          <Button title={t('Save journey preferences')} busy={busy} onPress={save} />
          <Button
            quiet
            title={t('Continue planning')}
            onPress={() => {
              setStep(0);
              setMessage('');
            }}
          />
        </>
      )}
    </Page>
  );
}
