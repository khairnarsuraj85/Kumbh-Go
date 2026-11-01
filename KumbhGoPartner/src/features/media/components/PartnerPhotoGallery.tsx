import React, {useState} from 'react';
import {Alert, Image, Text, View} from 'react-native';
import {launchImageLibrary} from 'react-native-image-picker';
import {useKit, Button, Choice, Message} from '../../../shared/components/Kit';
import {useLanguage} from '../../../core/i18n/LanguageProvider';
import {API_BASE_URL} from '../../../core/config/env';
import {deletePartnerPhoto, uploadPartnerPhoto} from '../api/media-api';
import {GalleryPhoto} from '../types/media';
import {capturePartnerFailure} from '../../../core/monitoring';

function photoUri(path: string) {
  return path.startsWith('http') ? path : `${API_BASE_URL}${path}`;
}

export function normalizeGallery(
  images: Array<GalleryPhoto | string> | null | undefined,
): GalleryPhoto[] {
  return (images ?? []).map((image, index) =>
    typeof image === 'string'
      ? {url: image, category: 'other', position: index}
      : {...image, position: index},
  );
}

export function PartnerPhotoGallery({
  title,
  categories,
  photos,
  scope,
  busy = false,
  onChange,
}: {
  title: string;
  categories: string[];
  photos: GalleryPhoto[];
  scope: 'hotel' | 'restaurant' | 'parking';
  busy?: boolean;
  onChange: (photos: GalleryPhoto[]) => Promise<void>;
}) {
  const {ui} = useKit();
  const {t} = useLanguage();
  const [category, setCategory] = useState(categories[0] ?? 'other');
  const [uploading, setUploading] = useState(false);
  const [uploadState, setUploadState] = useState<'IDLE' | 'UPLOADING' | 'UPLOADED' | 'FAILED'>('IDLE');
  const [message, setMessage] = useState('');

  async function addPhoto() {
    setMessage('');
    setUploadState('UPLOADING');
    try {
      const selection = await launchImageLibrary({
        mediaType: 'photo',
        selectionLimit: 1,
        maxWidth: 1800,
        maxHeight: 1800,
        quality: 0.8,
      });
      if (selection.didCancel) {
        setUploadState('IDLE');
        return;
      }
      const asset = selection.assets?.[0];
      if (selection.errorCode || !asset?.uri)
        throw new Error(selection.errorMessage || t('Could not select a photo.'));
      setUploading(true);
      const result = await uploadPartnerPhoto({
        uri: asset.uri,
        type: asset.type || 'image/jpeg',
        name: asset.fileName || 'partner-photo.jpg',
      });
      await onChange([
        ...photos,
        {url: result.data.url, category, position: photos.length},
      ]);
      setUploadState('UPLOADED');
      setMessage(t('Photo uploaded.'));
    } catch (error) {
      capturePartnerFailure(scope, 'upload_photo', error);
      setUploadState('FAILED');
      setMessage(error instanceof Error ? error.message : t('Photo upload failed.'));
    } finally {
      setUploading(false);
    }
  }

  async function replacePhotos(next: GalleryPhoto[]) {
    setMessage('');
    const ordered = next.map((photo, position) => ({...photo, position}));
    try {
      await onChange(ordered);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t('Could not update photos.'));
    }
  }

  async function removePhoto(index: number) {
    const removed = photos[index];
    setMessage('');
    try {
      await onChange(photos.filter((_, itemIndex) => itemIndex !== index));
      await deletePartnerPhoto(removed.url);
      setUploadState('IDLE');
      setMessage(t('Photo deleted.'));
    } catch (error) {
      capturePartnerFailure(scope, 'delete_photo', error);
      setMessage(error instanceof Error ? error.message : t('Could not delete this photo.'));
    }
  }

  function confirmRemovePhoto(index: number) {
    Alert.alert(
      t('Remove this photo?'),
      t('The photo will be removed from your saved listing.'),
      [
        {text: t('Keep photo'), style: 'cancel'},
        {
          text: t('Remove'),
          style: 'destructive',
          onPress: () => { removePhoto(index); },
        },
      ],
    );
  }

  return (
    <View style={ui.card}>
      <Text style={ui.heading}>{t(title)}</Text>
      <Text style={ui.caption}>{t('Choose a photo category before uploading.')}</Text>
      <View style={ui.wrap}>
        {categories.map(value => (
          <Choice
            key={value}
            label={value.replace(/_/g, ' ')}
            selected={category === value}
            onPress={() => setCategory(value)}
          />
        ))}
      </View>
      <Button
        title="Add photo"
        busy={uploading || busy}
        disabled={uploading || busy}
        onPress={() => addPhoto()}
      />
      {uploadState !== 'IDLE' ? (
        <Text style={ui.eyebrow}>{t(`Photo ${uploadState.toLowerCase()}`)}</Text>
      ) : null}
      <Message text={message} />
      {photos.map((photo, index) => (
        <View key={`${photo.url}-${index}`} style={ui.cardInset}>
          <Image
            accessibilityLabel={`${photo.category} photo`}
            source={{uri: photoUri(photo.url)}}
            style={ui.mediaImageCompact}
            resizeMode="cover"
          />
          <Text style={ui.body}>
            {t(photo.category.replace(/_/g, ' '))} · {t('Uploaded')}
          </Text>
          <View style={ui.row}>
            <Button
              quiet
              title="Move up"
              disabled={busy || index === 0}
              onPress={() => {
                const next = [...photos];
                [next[index - 1], next[index]] = [next[index], next[index - 1]];
                replacePhotos(next);
              }}
            />
            <Button
              quiet
              title="Move down"
              disabled={busy || index === photos.length - 1}
              onPress={() => {
                const next = [...photos];
                [next[index + 1], next[index]] = [next[index], next[index + 1]];
                replacePhotos(next);
              }}
            />
            <Button
              quiet
              title="Remove"
              disabled={busy}
              onPress={() => confirmRemovePhoto(index)}
            />
          </View>
        </View>
      ))}
      {!photos.length ? <Text style={ui.body}>{t('No photos uploaded yet.')}</Text> : null}
    </View>
  );
}
