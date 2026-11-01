jest.mock('react-native', () => ({
  Platform: {OS: 'android'},
}));

import {API_BASE_URL} from '../src/core/config/env';

describe('visitor API configuration', () => {
  it('uses the Android emulator host for the default development API', () => {
    expect(API_BASE_URL).toBe('http://10.0.2.2:5000');
  });
});
