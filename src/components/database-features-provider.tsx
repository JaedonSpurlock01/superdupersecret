"use client";

import { createContext, type ReactNode, useContext } from "react";

type DatabaseFeaturesValue = {
  /** The D1 database is bound and responding (cached server-side). */
  databaseAvailable: boolean;
};

const DatabaseFeaturesContext = createContext<DatabaseFeaturesValue>({
  databaseAvailable: true,
});

export function DatabaseFeaturesProvider({
  databaseAvailable,
  children,
}: {
  databaseAvailable: boolean;
  children: ReactNode;
}) {
  return (
    <DatabaseFeaturesContext.Provider value={{ databaseAvailable }}>
      {children}
    </DatabaseFeaturesContext.Provider>
  );
}

export function useDatabaseFeatures(): DatabaseFeaturesValue {
  return useContext(DatabaseFeaturesContext);
}
