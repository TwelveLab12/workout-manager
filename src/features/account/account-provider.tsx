"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { getAuthService } from "@/lib/auth";
import {
  getDexieWorkoutRepository,
  getWorkoutDatabase,
} from "@/lib/repositories/get-workout-repository";
import { getSupabaseClient } from "@/lib/supabase/client";
import { browserSyncEnvironment } from "@/lib/sync/start-sync";
import { SupabaseRemoteStore } from "@/lib/sync/supabase-remote-store";
import { NAV_ITEMS } from "@/features/navigation/nav-items";
import { useAnnouncer } from "@/features/workout/use-announcer";
import { AccountStore, type AccountState } from "./account-store";

interface AccountContextValue {
  state: AccountState;
  /** `null` hors d'un fournisseur (pages de test, rendu isolé) : le compte est alors « indisponible ». */
  store: AccountStore | null;
}

const UNAVAILABLE: AccountContextValue = { state: { status: "unavailable" }, store: null };
const AccountContext = createContext<AccountContextValue>(UNAVAILABLE);

/** Le compte et la synchro de l'application, avec les vraies dépendances du navigateur. */
export function createDefaultAccountStore(): AccountStore {
  return new AccountStore({
    auth: getAuthService(),
    db: getWorkoutDatabase(),
    repository: getDexieWorkoutRepository(),
    makeRemote: () => {
      const client = getSupabaseClient();
      if (!client) throw new Error("Supabase n'est pas configuré.");
      return new SupabaseRemoteStore(client);
    },
    env: browserSyncEnvironment(),
  });
}

/**
 * Suit la session et fait tourner la synchro tant que quelqu'un est connecté. Sans projet configuré,
 * il ne fait rien. Annonce aux lecteurs d'écran, une fois par changement, quand la synchro échoue,
 * passe hors ligne ou se rétablit (pas à chaque passe réussie).
 */
export function AccountProvider({
  store: injected,
  children,
}: {
  store?: AccountStore;
  children: React.ReactNode;
}) {
  const [store] = useState(() => injected ?? createDefaultAccountStore());
  useEffect(() => store.start(), [store]);
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getServerState);

  const { message, announce } = useAnnouncer();
  const previous = useRef("");
  useEffect(() => {
    const key = state.status === "signed-in" ? `in:${state.sync.status}` : state.status;
    const before = previous.current;
    previous.current = key;
    if (key === before) return;
    // Sur la page des réglages, l'état de la synchro est lu dans la page même : on ne l'annonce pas deux fois.
    if (window.location.pathname === NAV_ITEMS.settings.href) return;
    if (key === "in:error")
      announce("La synchronisation a échoué. Nouvelle tentative automatique.");
    else if (key === "in:offline")
      announce("Hors ligne : tes séances seront envoyées au retour du réseau.");
    else if (key === "in:idle" && (before === "in:error" || before === "in:offline")) {
      announce("Synchronisation rétablie.");
    }
  }, [state, announce]);

  return (
    <AccountContext.Provider value={{ state, store }}>
      {children}
      <p role="status" className="sr-only">
        {message}
      </p>
    </AccountContext.Provider>
  );
}

export function useAccount(): AccountContextValue {
  return useContext(AccountContext);
}
