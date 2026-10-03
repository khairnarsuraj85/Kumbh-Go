import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { request } from '../../core/api/api-client';
import {
  Page,
  Heading,
  Button,
  Choice,
  Message,
  useKit,
} from '../../shared/components/Kit';
type Preferences = Record<string, string | string[]>;
type Plan = { id: string; preferences: Preferences };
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

  const nav = useNavigation();
  const [options, setOptions] = useState<Record<string, string[]>>({});
  const [plans, setPlans] = useState<Plan[]>([]);
  const [prefs, setPrefs] = useState<Preferences>({});
  const [id, setId] = useState<string>();
  const [step, setStep] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const load = async () => {
    setBusy(true);
    try {
      const [choices, drafts] = await Promise.all([
        request<Record<string, string[]>>('/journeys/options'),
        request<Plan[]>('/journeys'),
      ]);
      setOptions(choices.data);
      setPlans(drafts.data);
      setMessage('');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not load plans.');
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    load();
  }, []);
  const save = async () => {
    setBusy(true);
    try {
      const result = await request<Plan>(id ? '/journeys/' + id : '/journeys', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify({ preferences: prefs }),
      });
      setId(result.data.id);
      setMessage(
        'Your journey preferences are saved. No bookings have been made.',
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not save your plan.');
    } finally {
      setBusy(false);
    }
  };
  const key = steps[step];
  return (
    <Page back={() => (step < 0 ? nav.goBack() : setStep(step - 1))}>
      <Heading
        eyebrow="YOUR PILGRIMAGE, YOUR PACE"
        title={
          step < 0
            ? 'Plan your journey'
            : step < 5
              ? titles[step]
              : 'Your journey at a glance'
        }
        subtitle={
          step < 0
            ? 'Bring your preferences together. You choose and book individual services when you are ready.'
            : step < 5
              ? `Step ${step + 1} of 5 · preferences only`
              : 'A starting point for your pilgrimage. Availability and prices are confirmed separately.'
        }
      />
      <Message text={message} />
      {step < 0 ? (
        <>
          <Button
            title="Start a new plan"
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
                'Continue · ' + (plan.preferences.arrival || 'Journey draft')
              }
              onPress={() => {
                setPrefs(plan.preferences);
                setId(plan.id);
                setMessage('');
                setStep(0);
              }}
            />
          ))}
          <Button quiet title="Refresh plans" busy={busy} onPress={load} />
        </>
      ) : step < 5 ? (
        <>
          {(options[key] || []).map(value => (
            <Choice
              key={value}
              label={value}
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
            title="Continue"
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
                <Text style={ui.eyebrow}>{field.toUpperCase()}</Text>
                <Text style={ui.body}>
                  {Array.isArray(prefs[field])
                    ? (prefs[field] as string[]).join(', ')
                    : prefs[field] || 'Not chosen'}
                </Text>
              </View>
            ))}
          </View>
          <Button title="Save journey preferences" busy={busy} onPress={save} />
          <Button
            quiet
            title="Continue planning"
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
