import {googleDirectionsUrl} from '../src/shared/maps/google-maps-url';

describe('googleDirectionsUrl', () => {
  it('builds a keyless universal directions URL with portable waypoints', () => {
    const url = googleDirectionsUrl({
      origin: 'Nashik Road',
      destination: 'Panchavati',
      waypoints: ['Stop 1', 'Stop 2', 'Stop 3', 'Stop 4'],
      travelMode: 'transit',
    });
    expect(url).toContain('https://www.google.com/maps/dir/?');
    expect(url).toContain('api=1');
    expect(url).toContain('origin=Nashik+Road');
    expect(url).toContain('destination=Panchavati');
    expect(url).toContain('waypoints=Stop+1%7CStop+2%7CStop+3');
    expect(url).not.toContain('Stop+4');
  });

  it('supports coordinate objects and rejects a missing destination', () => {
    expect(
      googleDirectionsUrl({
        destination: {latitude: 19.9975, longitude: 73.7898},
      }),
    ).toContain('destination=19.9975%2C73.7898');
    expect(googleDirectionsUrl({destination: '   '})).toBeNull();
  });
});
