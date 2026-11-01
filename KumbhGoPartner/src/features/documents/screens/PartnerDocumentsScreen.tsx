import React from 'react';
import {Text, View} from 'react-native';
import {FileCheck2, ShieldCheck} from 'lucide-react-native';
import {useWorkspace} from '../../../app/providers/PartnerWorkspaceProvider';
import {useKit, Heading, Page} from '../../../shared/components/Kit';
import {useLanguage} from '../../../core/i18n/LanguageProvider';
import {TransportDocumentsScreen} from '../../transport/screens/TransportDocumentsScreen';

function CommonDocuments() {
  const {ui, palette} = useKit();
  const {t} = useLanguage();
  const {profile, catalog} = useWorkspace();
  if (!profile) return null;

  const role = catalog?.roles.find(item => item.type === profile.partner_type);
  const attached = new Set(profile.documents.map(item => item.document_type));
  return (
    <Page>
      <View style={ui.row}>
        <ShieldCheck color={palette.green} />
        <Text style={ui.eyebrow}>{t('PARTNER VERIFICATION')}</Text>
      </View>
      <Heading
        title="Business documents"
        subtitle={role?.label ?? profile.partner_type.replace(/_/g, ' ')}
      />
      <View style={ui.card}>
        <Text style={ui.heading}>
          {t(profile.verification_status.replace(/_/g, ' '))}
        </Text>
        <Text style={ui.body}>
          {profile.review_note ||
            t('Document review is managed by the KumbhGo verification team.')}
        </Text>
      </View>
      <Text style={ui.caption}>
        {t('Only documents required by your partner category are listed here.')}
      </Text>
      {role?.documents.map(document => {
        const isUploaded = attached.has(document.key);
        return (
          <View key={document.key} style={ui.card}>
            <View style={ui.row}>
              {isUploaded ? (
                <FileCheck2 color={palette.green} />
              ) : null}
              <Text style={[ui.heading, ui.grow]}>{t(document.label)}</Text>
            </View>
            <Text style={ui.body}>
              {isUploaded
                ? t('Uploaded for review')
                : t('Not uploaded')}
            </Text>
          </View>
        );
      })}
    </Page>
  );
}

export function PartnerDocumentsScreen() {
  const {profile} = useWorkspace();
  return profile?.partner_type === 'AUTO_RICKSHAW' || profile?.partner_type === 'CAB' ? (
    <TransportDocumentsScreen />
  ) : (
    <CommonDocuments />
  );
}
