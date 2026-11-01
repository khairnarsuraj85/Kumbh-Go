import {listDiscovery} from './discovery-api';
import {DiscoveryQuery} from '../types/discovery';

export const listRestaurants = (query: DiscoveryQuery) => listDiscovery('restaurants', query);
export const listStays = (query: DiscoveryQuery) => listDiscovery('hotels', query);
export const listParking = (query: DiscoveryQuery) => listDiscovery('parking', query);
export const listPlaces = (query: DiscoveryQuery) => listDiscovery('places', query);
export const listBusStops = (query: DiscoveryQuery) => listDiscovery('bus/stops', query);
export const listBusRoutes = (query: DiscoveryQuery) => listDiscovery('bus/routes', query);
export const listBusPartnerRoutes = (query: DiscoveryQuery) => listDiscovery('bus/partner-routes', query);
