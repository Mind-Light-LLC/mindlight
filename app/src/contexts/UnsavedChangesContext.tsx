import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';

type UnsavedChangesContextType = {
  unsavedItems: string[];
  addUnsavedItem: (item: string) => void;
  removeUnsavedItem: (item: string) => void;
  clearUnsavedItems: () => void;
  hasUnsavedChanges: boolean;
};

const UnsavedChangesContext = createContext<UnsavedChangesContextType | null>(null);

export const UnsavedChangesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [unsavedItems, setUnsavedItems] = useState<string[]>([]);

  const addUnsavedItem = useCallback((item: string) => {
    setUnsavedItems((prev) => (prev.includes(item) ? prev : [...prev, item]));
  }, []);

  const removeUnsavedItem = useCallback((item: string) => {
    setUnsavedItems((prev) => prev.filter((i) => i !== item));
  }, []);

  const clearUnsavedItems = useCallback(() => {
    setUnsavedItems([]);
  }, []);

  const hasUnsavedChanges = unsavedItems.length > 0;

  const value = useMemo(
    () => ({
      unsavedItems,
      addUnsavedItem,
      removeUnsavedItem,
      clearUnsavedItems,
      hasUnsavedChanges,
    }),
    [unsavedItems, addUnsavedItem, removeUnsavedItem, clearUnsavedItems, hasUnsavedChanges],
  );

  return <UnsavedChangesContext.Provider value={value}>{children}</UnsavedChangesContext.Provider>;
};

export const useUnsavedChanges = () => {
  const context = useContext(UnsavedChangesContext);
  if (!context) {
    throw new Error('useUnsavedChanges must be used within an UnsavedChangesProvider');
  }
  return context;
};
