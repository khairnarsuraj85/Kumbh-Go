import React, { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import DateTimePicker, {
  DateTimePickerAndroid,
} from '@react-native-community/datetimepicker';
import { Button, useKit } from './Kit';
export function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const { ui, scheme } = useKit();

  const [show, setShow] = useState(false);
  const date = value ? new Date(value) : new Date(Date.now() + 86400000);
  const open = () => {
    if (Platform.OS === 'android')
      DateTimePickerAndroid.open({
        value: date,
        mode: 'date',
        minimumDate: new Date(),
        onChange: (event, selected) => {
          if (event.type !== 'set' || !selected) return;
          DateTimePickerAndroid.open({
            value: selected,
            mode: 'time',
            onChange: (timeEvent, time) => {
              if (timeEvent.type === 'set' && time)
                onChange(time.toISOString());
            },
          });
        },
      });
    else setShow(!show);
  };
  return (
    <View style={ui.headingGroup}>
      <Text style={ui.body}>{label}</Text>
      <Button
        quiet
        title={value ? date.toLocaleString() : 'Choose date & time'}
        onPress={open}
      />
      {show && (
        <DateTimePicker
          mode="datetime"
          themeVariant={scheme}
          value={date}
          minimumDate={new Date()}
          onChange={(_event, selected) => {
            if (selected) onChange(selected.toISOString());
          }}
        />
      )}
    </View>
  );
}
