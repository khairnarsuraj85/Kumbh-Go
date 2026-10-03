import { darkPalette, lightPalette } from '../../core/theme/theme';
import { DiscoveryItem } from '../../core/types/api';
import { PUBLIC_CONFIG } from '../../core/config/public-config';
// Adapted from the existing end-to-end branch. Only public place coordinates enter the WebView.
export function mapHtml(points: DiscoveryItem[], dark = false) {
  const palette = dark ? darkPalette : lightPalette;
  const data = JSON.stringify(
    points
      .filter(
        p => typeof p.latitude === 'number' && typeof p.longitude === 'number',
      )
      .map(p => ({
        lat: p.latitude,
        lon: p.longitude,
        name: p.name || 'Ghat',
      })),
  ).replace(/</g, '\\u003c');
  const tiles = JSON.stringify(PUBLIC_CONFIG.mapTileUrl).replace(
    /</g,
    '\\u003c',
  );
  return `<!doctype html><html><head><meta name="referrer" content="origin"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"><style>html,body,#map{height:100%;margin:0}body,.leaflet-container{background:${palette.bg};color:${palette.ink}}.leaflet-popup-content-wrapper,.leaflet-popup-tip,.leaflet-control-zoom a,.leaflet-control-attribution{background:${palette.surface};color:${palette.ink}}.leaflet-tile-pane{filter:${dark ? 'brightness(.65) saturate(.8)' : 'none'}}#notice{position:absolute;z-index:1000;background:${palette.surface};color:${palette.ink};padding:8px;bottom:28px;left:8px;border-radius:8px;font:12px sans-serif}</style></head><body><div id="map"></div><div id="notice">Loading map…</div><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script><script>if(typeof L!=='undefined'){const points=${data};const map=L.map('map').setView([19.9975,73.7898],13);const layer=L.tileLayer(${tiles},{maxZoom:19,attribution:'© OpenStreetMap contributors'}).addTo(map);layer.on('tileerror',()=>{document.getElementById('notice').textContent='Map unavailable. Use the places below.';map.removeLayer(layer)});points.forEach(p=>{const label=document.createElement('span');label.textContent=p.name;L.circleMarker([p.lat,p.lon],{color:'${palette.orange}',radius:8}).addTo(map).bindPopup(label)});if(points.length)map.fitBounds(points.map(p=>[p.lat,p.lon]),{padding:[30,30],maxZoom:15});document.getElementById('notice').textContent='Published ghats · no live crowd data';}else{document.getElementById('notice').textContent='Map unavailable. Use the places below.'}</script></body></html>`;
}
