import React from 'react';
import {Text, View} from 'react-native';
import type {Partner} from '../../features/onboarding/types/partner';
import {useLanguage} from '../../core/i18n/LanguageProvider';
import {StatusBadge, statusToneFor, useKit} from './Kit';

type PartnerSubscription = Partner['access']['subscription'];

export function PartnerSubscriptionCard({
  subscription,
}: {
  subscription: PartnerSubscription;
}) {
  const {ui} = useKit();
  const {language, t} = useLanguage();

  return (
    <View style={ui.card}>
      <View style={ui.sectionHeader}>
        <Text style={ui.heading}>{t('Subscription')}</Text>
        <StatusBadge
          label={subscription.status.replace(/_/g, ' ')}
          tone={statusToneFor(subscription.status)}
        />
      </View>
      <Text style={ui.body}>
        {t(subscription.plan.name)} · {t('Monthly subscription')}
      </Text>
      <Text style={ui.caption}>
        {t('App store pricing applies at checkout. Your access is verified by KumbhGo.')}
      </Text>
      {subscription.valid_until ? (
        <Text style={ui.caption}>
          {t('Access until ')}
          {new Date(subscription.valid_until).toLocaleDateString(language)}
        </Text>
      ) : null}
    </View>
  );
}
