import { logClientError } from "@/lib/api-error";
const SEND_NULL_VALUE = null;

/**
 * Stores data into localStorage. Automatically stringifies objects.
 */
export const storeData = <T>(key: string, value: T): void => {
  try {
    const parsedValue =
      typeof value === "object" && value !== null
        ? JSON.stringify(value)
        : String(value);

    localStorage.setItem(key, parsedValue);
  } catch (error) {
    logClientError("Dashboard operation failed", error);
  }
};

/**
 * Retrieves data from localStorage. Automatically parses JSON strings if applicable.
 */
export const retrieveData = <T>(key: string): T | null => {
  try {
    const value = localStorage.getItem(key);
    if (value === null) return SEND_NULL_VALUE;

    try {
      return JSON.parse(value) as T;
    } catch {
      // If JSON.parse fails, the value is a plain string
      return value as unknown as T;
    }
  } catch (error) {
    logClientError("Dashboard operation failed", error);
    return SEND_NULL_VALUE;
  }
};

/**
 * Removes a specific item from localStorage using its key.
 */
export const removeData = (key: string): void => {
  try {
    localStorage.removeItem(key);
  } catch (error) {
    logClientError("Dashboard operation failed", error);
  }
};

/**
 * Clears all data from localStorage.
 */
export const clearData = (): void => {
  try {
    localStorage.clear();
  } catch (error) {
    logClientError("Dashboard operation failed", error);
  }
};
