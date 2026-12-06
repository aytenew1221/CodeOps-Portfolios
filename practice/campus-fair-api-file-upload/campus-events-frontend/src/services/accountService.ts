import { getAuthToken, type AuthUser } from "@/services/authService";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api"
).replace(/\/$/, "");

export type ManagedAccount = AuthUser;

interface StaffCreationResponse {
  message: string;
  user: ManagedAccount;
}

function getHeaders(): HeadersInit {
  const token = getAuthToken();

  if (!token) {
    throw new Error("Your session has expired. Please log in again.");
  }

  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
}

async function handleResponse<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const message = data?.message;

    throw new Error(
      Array.isArray(message)
        ? message.join(", ")
        : message || "Account management request failed.",
    );
  }

  return data as T;
}

export async function getAccounts(): Promise<ManagedAccount[]> {
  let response: Response;

  try {
    response = await fetch(`${API_URL}/users`, {
      method: "GET",
      headers: getHeaders(),
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("session")) {
      throw error;
    }

    throw new Error("Cannot connect to the Campus Events API.");
  }

  return handleResponse<ManagedAccount[]>(response);
}

export async function createStaffAccount(input: {
  name: string;
  email: string;
  password: string;
}): Promise<StaffCreationResponse> {
  let response: Response;

  try {
    response = await fetch(`${API_URL}/auth/staff`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify(input),
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("session")) {
      throw error;
    }

    throw new Error("Cannot connect to the Campus Events API.");
  }

  return handleResponse<StaffCreationResponse>(response);
}

export async function createOrganizerAccount(input: {
  name: string;
  email: string;
  password: string;
}): Promise<StaffCreationResponse> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}/auth/organizers`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify(input),
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("session")) throw error;
    throw new Error("Cannot connect to the Campus Events API.");
  }
  return handleResponse<StaffCreationResponse>(response);
}

export async function updateAccountStatus(
  id: string,
  isActive: boolean,
): Promise<ManagedAccount> {
  let response: Response;

  try {
    response = await fetch(
      `${API_URL}/users/${encodeURIComponent(id)}/status`,
      {
        method: "PATCH",
        headers: getHeaders(),
        body: JSON.stringify({ isActive }),
        cache: "no-store",
      },
    );
  } catch (error) {
    if (error instanceof Error && error.message.includes("session")) {
      throw error;
    }

    throw new Error("Cannot connect to the Campus Events API.");
  }

  return handleResponse<ManagedAccount>(response);
}
