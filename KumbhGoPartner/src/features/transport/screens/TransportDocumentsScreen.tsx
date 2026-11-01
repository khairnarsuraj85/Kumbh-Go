import React from 'react';
import { Linking, Text, View } from 'react-native';
import { CheckCircle2, FileText } from 'lucide-react-native';
import { useSession } from '../../../app/providers/SessionProvider';
import { useWorkspace } from '../../../app/providers/PartnerWorkspaceProvider';
import { useLanguage } from '../../../core/i18n/LanguageProvider';
import { Button, Heading, Message, Page, useKit } from '../../../shared/components/Kit';
import { useTransportLocalProfile } from '../hooks/useTransportLocalProfile';
import { captureTransportFailure } from '../services/transport-monitoring';

export function TransportDocumentsScreen() {
  const { palette, ui } = useKit();
  const { t } = useLanguage();
  const { user } = useSession();
  const { profile, catalog } = useWorkspace();
  const transportRole = profile?.partner_type === 'CAB' ? 'CAB' : 'AUTO_RICKSHAW';
  const local = useTransportLocalProfile(user?.id, transportRole);
  const role = catalog?.roles.find(item => item.type === transportRole);

  if (!profile || !role) return null;
  const uploaded = new Set(profile.documents.map(document => document.document_type));

  return (
    <Page>
      <Heading
        eyebrow="TRANSPORT DOCUMENTS"
        title="Verification checklist"
        subtitle="Upload status is shown from KumbhGo. Individual document approval is not available in the current API."
      />
      <View style={ui.card}>
        <View style={ui.row}>
          <FileText color={palette.orange} />
          <Text style={ui.heading}>{t('Overall verification')}</Text>
        </View>
        <Text style={ui.body}>{t(profile.verification_status.replace(/_/g, ' '))}</Text>
        {profile.review_note ? <Text style={ui.body}>{profile.review_note}</Text> : null}
        <Text style={ui.caption}>{t('A partner badge is shown only after backend approval.')}</Text>
      </View>
      {role.documents.map(document => {
        const isUploaded = uploaded.has(document.key);
        const previewUri = local.profile?.documentPreviewUris[document.key];
        return (
          <View key={document.key} style={ui.card}>
            <View style={ui.row}>
              {isUploaded ? <CheckCircle2 color={palette.green} /> : null}
              <Text style={[ui.heading, ui.grow]}>{t(document.label)}</Text>
            </View>
            <Text style={ui.eyebrow}>
              {isUploaded ? t('UPLOADED') : document.required ? t('REQUIRED · NOT UPLOADED') : t('OPTIONAL · NOT UPLOADED')}
            </Text>
            <Text style={ui.caption}>{document.required ? t('Required for submission') : t('Optional for submission')}</Text>
            {previewUri ? (
              <Button
                quiet
                title="Preview saved copy"
                onPress={() => {
                  Linking.openURL(previewUri).catch(error => {
                    captureTransportFailure('preview_document', error);
                  });
                }}
              />
            ) : isUploaded ? (
              <Text style={ui.caption}>{t('The API confirms upload, but a local preview was not saved on this device.')}</Text>
            ) : null}
          </View>
        );
      })}
      <Message text={local.error} />
    </Page>
  );
}
