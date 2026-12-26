import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithCredential,
  signInWithPopup,
  User,
} from 'firebase/auth';

import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/gmail.send',
];

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({
  prompt: 'select_account',
});

let isSigningIn = false;
// In-memory cache only (never stored in localStorage/sessionStorage)
let cachedAccessToken: string | null = null;

export class UnauthorizedError extends Error {
  constructor(message = 'Sesi akses Google telah berakhir. Silakan masuk kembali.') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

export function initAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
}

export async function googleSignIn(): Promise<{
  user: User;
  accessToken: string;
}> {
  try {
    isSigningIn = true;

    if (Capacitor.isNativePlatform()) {
      const result = await FirebaseAuthentication.signInWithGoogle({
        scopes: SCOPES,
      });
      const idToken = result.credential?.idToken;
      const accessToken = result.credential?.accessToken;
      if (!idToken || !accessToken) {
        throw new Error('Gagal mendapatkan token akses dari akun Google.');
      }
      const credential = GoogleAuthProvider.credential(idToken, accessToken);
      const userCredential = await signInWithCredential(auth, credential);
      cachedAccessToken = accessToken;
      return { user: userCredential.user, accessToken: cachedAccessToken };
    }

    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Gagal mendapatkan token akses dari akun Google.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function reauthenticateCreatorAccount(expectedEmail: string): Promise<{
  user: User;
  accessToken: string | null;
}> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Sesi akun Google tidak ditemukan. Silakan masuk ulang terlebih dahulu.');
  }
  const normalizedExpected = expectedEmail.trim().toLowerCase();
  if ((currentUser.email ?? '').trim().toLowerCase() !== normalizedExpected) {
    throw new Error('Hanya akun Google pembuat dompet yang dapat mengatur ulang kata sandi.');
  }

  const reauthProvider = new GoogleAuthProvider();
  for (const scope of SCOPES) {
    reauthProvider.addScope(scope);
  }
  reauthProvider.setCustomParameters({
    login_hint: expectedEmail.trim(),
    prompt: 'select_account',
  });

  try {
    isSigningIn = true;
    const result = await reauthenticateWithPopup(currentUser, reauthProvider);
    if ((result.user.email ?? '').trim().toLowerCase() !== normalizedExpected) {
      throw new Error('Akun Google yang dipilih tidak cocok dengan pembuat dompet.');
    }
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      cachedAccessToken = credential.accessToken;
    }
    return {
      user: result.user,
      accessToken: credential?.accessToken ?? cachedAccessToken,
    };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/user-mismatch') {
      throw new Error('Akun Google yang dipilih berbeda dengan pembuat dompet ini.');
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Verifikasi akun Google dibatalkan.');
    }
    if (code === 'auth/popup-blocked') {
      throw new Error('Pop-up Google diblokir browser. Izinkan pop-up lalu coba lagi.');
    }
    if (err instanceof Error && err.message) {
      throw err;
    }
    throw new Error('Gagal memverifikasi ulang akun Google pembuat dompet.');
  } finally {
    isSigningIn = false;
  }
}

export async function refreshGooglePermissions(): Promise<{
  user: User;
  accessToken: string;
}> {
  const currentUser = auth.currentUser;
  const refreshProvider = new GoogleAuthProvider();
  for (const scope of SCOPES) {
    refreshProvider.addScope(scope);
  }
  if (currentUser?.email) {
    refreshProvider.setCustomParameters({
      login_hint: currentUser.email,
      prompt: 'consent select_account',
    });
  } else {
    refreshProvider.setCustomParameters({
      prompt: 'consent select_account',
    });
  }

  try {
    isSigningIn = true;
    const result = currentUser
      ? await reauthenticateWithPopup(currentUser, refreshProvider)
      : await signInWithPopup(auth, refreshProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Gagal mendapatkan token akses baru dari Google.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Izin akses Gmail dibatalkan.');
    }
    if (code === 'auth/popup-blocked') {
      throw new Error('Pop-up Google diblokir browser. Izinkan pop-up lalu coba lagi.');
    }
    if (code === 'auth/user-mismatch') {
      throw new Error('Pilih akun Google yang sama dengan sesi saat ini.');
    }
    if (err instanceof Error && err.message) {
      throw err;
    }
    throw new Error('Gagal memperbarui izin akun Google.');
  } finally {
    isSigningIn = false;
  }
}

export async function getAccessToken(): Promise<string | null> {
  return cachedAccessToken;
}

export function clearCachedAccessToken(): void {
  cachedAccessToken = null;
}

export async function logout(): Promise<void> {
  cachedAccessToken = null;
  await auth.signOut();
}
