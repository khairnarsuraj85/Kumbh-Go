import React from 'react';
import {Text, View} from 'react-native';
import {Choice, useKit} from '../../../shared/components/Kit';
import {useLanguage} from '../../../core/i18n/LanguageProvider';

export function PartnerOptionPicker({
  title,
  options,
  value,
  multiple = false,
  onChange,
}: {
  title: string;
  options: string[];
  value: string | string[];
  multiple?: boolean;
  onChange: (value: string | string[]) => void;
}) {
  const {ui} = useKit();
  const {t} = useLanguage();
  const selected = Array.isArray(value) ? value : value ? [value] : [];
  const label = (option: string) =>
    option.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  return (
    <View style={ui.headingGroup}>
      <Text style={ui.heading}>{t(title)}</Text>
      <View
        accessibilityRole={multiple ? 'group' : 'radiogroup'}
        accessibilityLabel={t(title)}
        style={ui.wrap}
      >
        {options.map(option => (
          <Choice
            key={option}
            label={label(option)}
            selected={selected.includes(option)}
            selectionMode={multiple ? 'multiple' : 'single'}
            onPress={() => {
              if (!multiple) {
                onChange(option);
                return;
              }
              onChange(
                selected.includes(option)
                  ? selected.filter(item => item !== option)
                  : [...selected, option],
              );
            }}
          />
        ))}
      </View>
    </View>
  );
}
