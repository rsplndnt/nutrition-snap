import * as SecureStore from 'expo-secure-store';

const API_KEY = 'anthropic_api_key';

export async function getApiKey(): Promise<string | null> {
  return await SecureStore.getItemAsync(API_KEY);
}

export async function setApiKey(value: string): Promise<void> {
  await SecureStore.setItemAsync(API_KEY, value);
}

export async function clearApiKey(): Promise<void> {
  await SecureStore.deleteItemAsync(API_KEY);
}
