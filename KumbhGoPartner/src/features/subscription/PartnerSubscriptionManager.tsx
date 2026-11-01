import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Platform, Text} from 'react-native';
import {
  deepLinkToSubscriptions,
  deepLinkToSubscriptionsIOS,
  finishTransaction,
  useIAP,
  type Purchase,
} from 'react-native-iap';
import {useWorkspace} from '../../app/providers/PartnerWorkspaceProvider';
import {request} from '../../core/api/api-client';
import {useLanguage} from '../../core/i18n/LanguageProvider';
import {Button, Message, useKit} from '../../shared/components/Kit';

type BillingConfig = {
  store: 'apple' | 'google';
  product_id: string;
  account_id: string;
  currency: string;
};

export function PartnerSubscriptionManager() {
  const {ui} = useKit();
  const {t} = useLanguage();
  const {profile, refresh, developmentPreview} = useWorkspace();
  const [config, setConfig] = useState<BillingConfig | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const processing = useRef(new Set<string>());
  const store = Platform.OS === 'ios' ? 'apple' : 'google';

  const verifyPurchase = useCallback(async (purchase: Purchase) => {
    if (!profile || !purchase.purchaseToken || purchase.purchaseState !== 'purchased') {
      return false;
    }
    const transactionKey = `${purchase.store}:${purchase.id}`;
    if (processing.current.has(transactionKey)) return false;
    processing.current.add(transactionKey);
    setBusy(true);
    setMessage('');
    try {
      const billing = config || (await request<BillingConfig>(
        `/partners/me/subscription/billing-config?store=${store}`,
      )).data;
      if (purchase.productId !== billing.product_id) {
        throw new Error(t('The store returned an unexpected subscription product.'));
      }
      const verified = await request<{
        verified: boolean;
        status: string;
        valid_until: string;
      }>('/partners/me/subscription/store-purchases/verify', {
        method: 'POST',
        body: JSON.stringify({
          store,
          product_id: purchase.productId,
          purchase_token: purchase.purchaseToken,
        }),
      });
      if (!verified.data.verified || verified.data.status !== 'ACTIVE') {
        throw new Error(t('The store purchase is not active yet.'));
      }
      await finishTransaction({purchase, isConsumable: false});
      await refresh();
      setMessage(t('Subscription verified with the app store.'));
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t('Could not verify this store purchase.'));
      return false;
    } finally {
      processing.current.delete(transactionKey);
      setBusy(false);
    }
  }, [config, profile, refresh, store, t]);

  const onPurchaseSuccess = useCallback((purchase: Purchase) => {
    verifyPurchase(purchase).catch(() => undefined);
  }, [verifyPurchase]);
  const onPurchaseError = useCallback((error: {message: string}) => {
    setBusy(false);
    setMessage(error.message || t('The store could not complete this purchase.'));
  }, [t]);
  const {
    availablePurchases,
    connected,
    fetchProducts,
    getAvailablePurchases,
    requestPurchase,
    subscriptions,
  } = useIAP({onPurchaseSuccess, onPurchaseError});

  useEffect(() => {
    if (!profile || developmentPreview || !connected) return;
    let active = true;
    request<BillingConfig>(`/partners/me/subscription/billing-config?store=${store}`)
      .then(async result => {
        if (!active) return;
        setConfig(result.data);
        await fetchProducts({skus: [result.data.product_id], type: 'subs'});
      })
      .catch(error => {
        if (active) setMessage(error instanceof Error ? error.message : t('Store billing is unavailable.'));
      });
    return () => { active = false; };
  }, [connected, developmentPreview, fetchProducts, profile, store, t]);

  useEffect(() => {
    if (!config || !availablePurchases.length) return;
    const owned = availablePurchases.filter(item => item.productId === config.product_id);
    owned.forEach(item => verifyPurchase(item).catch(() => undefined));
  }, [availablePurchases, config, verifyPurchase]);

  if (!profile || developmentPreview || profile.verification_status !== 'APPROVED') {
    return null;
  }

  const product = subscriptions.find(item => item.id === config?.product_id);
  const subscriptionStatus = profile.access.subscription.status;
  const hasStorePurchase = Boolean(profile.access.subscription.billing_store);
  const productUnavailable = Boolean(connected && config && !product);
  const buy = async () => {
    if (!config || !connected) {
      setMessage(t('Connect to the app store and try again.'));
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      if (store === 'apple') {
        await requestPurchase({
          type: 'subs',
          request: {apple: {sku: config.product_id, appAccountToken: config.account_id}},
        });
      } else {
        const offer = product?.platform === 'android' ? product.subscriptionOffers?.[0] : undefined;
        await requestPurchase({
          type: 'subs',
          request: {
            google: {
              skus: [config.product_id],
              obfuscatedAccountId: config.account_id,
              ...(offer?.offerTokenAndroid
                ? {subscriptionOffers: [{sku: config.product_id, offerToken: offer.offerTokenAndroid}]}
                : {}),
            },
          },
        });
      }
    } catch (error) {
      setBusy(false);
      setMessage(error instanceof Error ? error.message : t('Could not start store checkout.'));
    }
  };
  const manage = async () => {
    try {
      if (store === 'apple') await deepLinkToSubscriptionsIOS();
      else await deepLinkToSubscriptions({
        skuAndroid: config?.product_id,
        packageNameAndroid: 'com.kumbhgopartner',
      });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t('Could not open store subscription settings.'));
    }
  };

  return (
    <>
      <Text style={ui.caption}>
        {product?.displayPrice
          ? t('App store price: {price} per month').replace('{price}', product.displayPrice)
          : t('The app store shows the current subscription price before purchase.')}
      </Text>
      {productUnavailable ? (
        <Message text={t('The subscription product is not available in this store yet. Check the store catalog setup.')} />
      ) : null}
      {hasStorePurchase ? (
        <Button quiet title={t('Manage app store subscription')} busy={busy} onPress={manage} />
      ) : null}
      {subscriptionStatus === 'TRIAL' ? (
        <Text style={ui.caption}>
          {t('Your {days}-day KumbhGo trial is active. Store billing becomes available after it ends.')
            .replace('{days}', String(profile.access.subscription.plan.trial_days))}
        </Text>
      ) : subscriptionStatus === 'ACTIVE' ? (
        <Text style={ui.caption}>{t('Your partner subscription is currently active.')}</Text>
      ) : (
        <Button
          title={t('Subscribe through {store}').replace('{store}', store === 'apple' ? 'App Store' : 'Google Play')}
          busy={busy}
          disabled={!connected || !config || !product}
          onPress={buy}
        />
      )}
      <Button quiet title={t('Restore store purchase')} busy={busy} disabled={!connected} onPress={() => {
        setBusy(true);
        getAvailablePurchases({onlyIncludeActiveItemsIOS: true})
          .then(() => setMessage(t('Checking purchases with the app store.')))
          .catch(error => setMessage(error instanceof Error ? error.message : t('Could not restore store purchases.')))
          .finally(() => setBusy(false));
      }} />
      <Message text={message} />
    </>
  );
}
