import {request} from '../../../core/api/api-client';
import {
  MenuCategory,
  MenuItem,
  RestaurantListing,
} from '../types/restaurant';

export async function getRestaurantListing(businessId: string) {
  return request<RestaurantListing | null>(`/businesses/${businessId}/listing`);
}

export async function saveRestaurantListing(
  businessId: string,
  input: Omit<RestaurantListing, 'id'>,
) {
  return request<RestaurantListing>(`/businesses/${businessId}/listing`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export async function listMenuCategories(businessId: string) {
  return request<MenuCategory[]>(`/businesses/${businessId}/menu/categories`);
}

export async function addMenuCategory(
  businessId: string,
  name: string,
  position = 0,
) {
  return request<MenuCategory>(`/businesses/${businessId}/menu/categories`, {
    method: 'POST',
    body: JSON.stringify({name, position}),
  });
}

export async function updateMenuCategory(
  businessId: string,
  categoryId: string,
  input: Partial<Pick<MenuCategory, 'name' | 'position' | 'is_active'>>,
) {
  return request<MenuCategory>(
    `/businesses/${businessId}/menu/categories/${categoryId}`,
    {method: 'PATCH', body: JSON.stringify(input)},
  );
}

export async function deleteMenuCategory(businessId: string, categoryId: string) {
  return request<null>(
    `/businesses/${businessId}/menu/categories/${categoryId}`,
    {method: 'DELETE'},
  );
}

export async function listMenuItems(businessId: string) {
  return request<MenuItem[]>(`/businesses/${businessId}/menu`);
}

export type MenuItemInput = Omit<MenuItem, 'id' | 'category'>;

export async function addMenuItem(businessId: string, input: MenuItemInput) {
  return request<MenuItem>(`/businesses/${businessId}/menu`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateMenuItem(
  businessId: string,
  itemId: string,
  input: Partial<MenuItemInput>,
) {
  return request<MenuItem>(`/businesses/${businessId}/menu/${itemId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function deleteMenuItem(businessId: string, itemId: string) {
  return request<null>(`/businesses/${businessId}/menu/${itemId}`, {
    method: 'DELETE',
  });
}
