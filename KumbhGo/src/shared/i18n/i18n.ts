export type SupportedLanguage = 'en-IN' | 'hi-IN' | 'mr-IN';

type TranslationKey = 'welcome' | 'food' | 'stay' | 'parking' | 'auto' | 'bus' | 'explore' | 'help';

const translations: Record<SupportedLanguage, Record<TranslationKey, string>> = {
  'en-IN': {welcome: 'What do you need right now?', food: 'Food', stay: 'Stay', parking: 'Parking', auto: 'Auto', bus: 'Bus', explore: 'Explore', help: 'Help'},
  'hi-IN': {welcome: 'अभी आपको क्या चाहिए?', food: 'भोजन', stay: 'ठहरना', parking: 'पार्किंग', auto: 'ऑटो', bus: 'बस', explore: 'खोजें', help: 'मदद'},
  'mr-IN': {welcome: 'आत्ता तुम्हाला काय हवे आहे?', food: 'अन्न', stay: 'निवास', parking: 'पार्किंग', auto: 'ऑटो', bus: 'बस', explore: 'शोधा', help: 'मदत'},
};

export function translate(language: SupportedLanguage, key: TranslationKey) {
  return translations[language][key];
}
